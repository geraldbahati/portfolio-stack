import {
  Color,
  type ColorRepresentation,
  CustomBlending,
  EqualStencilFunc,
  FrontSide,
  GLSL3,
  type IUniform,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  type Side,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  ZeroFactor,
} from "three";

import { NOISE, OUTPUTS } from "./glsl";

interface SpaceLightOptions {
  shade: ColorRepresentation;
  mid: ColorRepresentation;
  lit: ColorRepresentation;
  /** Direction towards the key light and how strongly it shapes forms, 0..1. */
  key?: { direction: readonly [number, number, number]; amount: number };
  /** Colours of the two baked light groups (atlas G and B). */
  lightA?: ColorRepresentation;
  lightB?: ColorRepresentation;
  fog?: { color: ColorRepresentation; near: number; far: number };
  grain?: number;
}

/** Uniforms shared by reference with every material in a space, so one write relights the room. */
export class SpaceLight {
  readonly shade = new Color();
  readonly mid = new Color();
  readonly lit = new Color();
  readonly fogColor = new Color();
  readonly fogRange = new Vector2(1e5, 2e5);
  readonly key = new Vector4(0, 1, 0, 0);
  /** Colour in rgb, strength in w. */
  readonly lightA = new Vector4(1, 1, 1, 0);
  readonly lightB = new Vector4(1, 1, 1, 0);
  readonly clip = new Vector4(0, 0, 0, 1);
  readonly uniforms: Record<string, IUniform>;

  /** Two lights in one space keep the same time, and are cut off by the same doorway. */
  constructor(options: SpaceLightOptions, beside?: SpaceLight) {
    this.shade.set(options.shade);
    this.mid.set(options.mid);
    this.lit.set(options.lit);
    if (options.key) {
      const [x, y, z] = options.key.direction;
      const direction = new Vector3(x, y, z).normalize();
      this.key.set(direction.x, direction.y, direction.z, options.key.amount);
    }
    if (options.lightA) this.setLight("lightA", options.lightA, 1);
    if (options.lightB) this.setLight("lightB", options.lightB, 1);
    if (options.fog) {
      this.fogColor.set(options.fog.color);
      this.fogRange.set(options.fog.near, options.fog.far);
    }
    this.uniforms = {
      uShade: { value: this.shade },
      uMid: { value: this.mid },
      uLit: { value: this.lit },
      uFogColor: { value: this.fogColor },
      uFogRange: { value: this.fogRange },
      uKey: { value: this.key },
      uLightA: { value: this.lightA },
      uLightB: { value: this.lightB },
      uClip: { value: this.clip },
      uGrain: { value: options.grain ?? 0.22 },
      uTime: { value: 0 },
      uBoil: { value: 0 },
      uPixel: { value: 1 },
    };
    if (!beside) return;
    const { uBoil, uClip, uPixel, uTime } = beside.uniforms as Required<typeof beside.uniforms>;
    Object.assign(this.uniforms, { uBoil, uClip, uPixel, uTime });
  }

  setLight(group: "lightA" | "lightB", color: ColorRepresentation, strength: number) {
    const { r, g, b } = scratch.set(color);
    this[group].set(r, g, b, strength);
  }
}

const scratch = new Color();

/** Materials only draw where the stage has marked the stencil, which is how portals are cut. */
const PORTAL_STENCIL = {
  stencilWrite: true,
  stencilWriteMask: 0,
  stencilFunc: EqualStencilFunc,
  stencilRef: 1,
} as const;

export interface InkMaterialOptions {
  light: SpaceLight;
  /** Baked light: ambient occlusion in R, the two light groups in G and B. */
  atlas?: Texture | null;
  /** Multiplies vertex colours, or is the colour itself when the mesh has none. */
  color?: ColorRepresentation;
  /** 1 ignores the room's light and shows the plain colour. */
  unlit?: number;
  /** How strongly the surface blooms. */
  glow?: number;
  /** Line ID for meshes without vertex colours. 0 draws no lines. */
  part?: number;
  side?: Side;
  uniforms?: Record<string, IUniform>;
  /** Declarations placed before `main` in both stages. */
  head?: string;
  /** Extra values handed from the vertex to the fragment stage, such as `vec3 vFlat`. */
  varyings?: readonly string[];
  /** Edits `vec3 local` and `vec3 normalLocal` before the model transform. */
  local?: string;
  /** Edits `vec3 world` and `vec3 normalWorld` after it. */
  vertex?: string;
  /**
   * Edits `albedo`, `baked`, `unlit`, `glow` and `part` before lighting. Surfaces that show small
   * print set `lettered`, which keeps it sharp. A `part` below zero is outlined in chalk.
   */
  surface?: string;
  /** Edits the lit `color` before fog. */
  finish?: string;
  /** Edits `color`, `glow` and `part` at the very end. */
  veil?: string;
}

export function createInkMaterial(options: InkMaterialOptions) {
  const { head = "", local = "", vertex = "", surface = "", finish = "", veil = "" } = options;
  const { varyings = [] } = options;
  return new ShaderMaterial({
    glslVersion: GLSL3,
    vertexColors: true,
    side: options.side ?? FrontSide,
    ...PORTAL_STENCIL,
    defines: options.atlas ? { USE_ATLAS: "" } : {},
    uniforms: {
      ...options.light.uniforms,
      uAtlas: { value: options.atlas ?? null },
      uColor: { value: new Color(options.color ?? 0xffffff) },
      uUnlit: { value: options.unlit ?? 0 },
      uGlow: { value: options.glow ?? 0 },
      uPart: { value: options.part ?? 0.5 },
      ...options.uniforms,
    },
    vertexShader: /* glsl */ `
out vec3 vWorld;
out vec3 vNormalWorld;
out vec3 vNormalView;
out vec3 vTint;
out vec2 vUv;
out float vDistance;
flat out float vPart;
uniform float uTime;
uniform float uPart;
${varyings.map((varying) => `out ${varying};`).join("\n")}
${NOISE}
${head}
void main() {
  vec3 local = position;
  vec3 normalLocal = normal;
  vUv = uv;
  vTint = vec3(1.0);
  vPart = uPart;
  #ifdef USE_COLOR_ALPHA
    vTint = color.rgb;
    vPart = color.a;
  #endif
  ${local}
  #ifdef USE_INSTANCING
    local = (instanceMatrix * vec4(local, 1.0)).xyz;
    normalLocal = mat3(instanceMatrix) * normalLocal;
    vPart = 0.02 + fract(vPart + float(gl_InstanceID % 47) * 0.0207) * 0.96;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vTint *= instanceColor;
  #endif
  vec3 world = (modelMatrix * vec4(local, 1.0)).xyz;
  vec3 normalWorld = normalize(mat3(modelMatrix) * normalLocal);
  ${vertex}
  vec4 view = viewMatrix * vec4(world, 1.0);
  vWorld = world;
  vNormalWorld = normalWorld;
  vNormalView = mat3(viewMatrix) * normalWorld;
  vDistance = -view.z;
  gl_Position = projectionMatrix * view;
}
`,
    fragmentShader: /* glsl */ `
${OUTPUTS}
in vec3 vWorld;
in vec3 vNormalWorld;
in vec3 vNormalView;
in vec3 vTint;
in vec2 vUv;
in float vDistance;
flat in float vPart;
uniform sampler2D uAtlas;
uniform vec3 uColor, uShade, uMid, uLit, uFogColor;
uniform vec2 uFogRange;
uniform vec4 uKey, uLightA, uLightB, uClip;
uniform float uUnlit, uGlow, uGrain, uTime, uBoil, uPixel;
${NOISE}
vec3 threeTone(float level) {
  vec3 tone = mix(uShade, uMid, smoothstep(0.08, 0.5, level));
  return mix(tone, uLit, smoothstep(0.5, 0.94, level));
}
${varyings.map((varying) => `in ${varying};`).join("\n")}
${head}
void main() {
  if (dot(uClip.xyz, vWorld) + uClip.w < 0.0) discard;
  float facing = gl_FrontFacing ? 1.0 : -1.0;
  vec3 normalWorld = normalize(vNormalWorld) * facing;
  vec3 albedo = vTint * uColor;
  vec3 baked = vec3(1.0, 0.0, 0.0);
  #ifdef USE_ATLAS
    baked = texture(uAtlas, vUv).rgb;
  #endif
  float unlit = uUnlit;
  float glow = uGlow;
  float part = vPart;
  bool lettered = false;
  float speck = (hash(floor(gl_FragCoord.xy / uPixel) + uBoil * 7.0) - 0.5) * uGrain;
  ${surface}
  float level = baked.r * mix(1.0, dot(normalWorld, uKey.xyz) * 0.5 + 0.5, uKey.w);
  vec3 tone = threeTone(level + speck);
  float chroma = max(albedo.r, max(albedo.g, albedo.b)) - min(albedo.r, min(albedo.g, albedo.b));
  tone = mix(tone, vec3(dot(tone, vec3(0.3, 0.5, 0.2))) * 1.12, chroma * 0.6);
  vec3 color = albedo * tone;
  color = mix(color, albedo * uLightA.rgb, smoothstep(0.02, 0.9, baked.g * uLightA.a * (1.0 + speck * 2.0)));
  color = mix(color, albedo * uLightB.rgb, smoothstep(0.02, 0.9, baked.b * uLightB.a * (1.0 + speck * 2.0)));
  color = mix(color, albedo, unlit);
  ${finish}
  color = mix(color, uFogColor, smoothstep(uFogRange.x, uFogRange.y, vDistance));
  ${veil}
  color += (hash(gl_FragCoord.xy + 3.7) - 0.5) / 255.0;
  outColor = vec4(color, glow);
  vec2 bend = normalize(vNormalView).xy * facing;
  outInk = vec4(bend, (lettered ? -1.0 : 1.0) / max(vDistance, 0.01), part);
}
`,
  });
}

interface OverlayOptions {
  light: SpaceLight;
  uniforms?: Record<string, IUniform>;
  /** Adds light instead of covering what is behind it. */
  additive?: boolean;
  side?: Side;
  depthTest?: boolean;
  head?: string;
  /** Edits `vec3 local` before the model transform. */
  local?: string;
  /** Edits `vec3 world` after it. */
  vertex?: string;
  /** Sets `color`, `alpha` and `glow`. `vUv` and `vWorld` are available. */
  fragment: string;
}

/** Glass, beams, smoke and other see-through layers. They never leave ink lines. */
export function createOverlayMaterial(options: OverlayOptions) {
  const { head = "", local = "", vertex = "", additive = false } = options;
  return new ShaderMaterial({
    glslVersion: GLSL3,
    transparent: true,
    depthWrite: false,
    depthTest: options.depthTest ?? true,
    side: options.side ?? FrontSide,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: additive ? OneFactor : OneMinusSrcAlphaFactor,
    blendSrcAlpha: additive ? OneFactor : ZeroFactor,
    blendDstAlpha: OneFactor,
    ...PORTAL_STENCIL,
    uniforms: { ...options.light.uniforms, ...options.uniforms },
    vertexShader: /* glsl */ `
out vec2 vUv;
out vec3 vWorld;
out float vDistance;
flat out float vInstance;
uniform float uTime;
${NOISE}
${head}
void main() {
  vec3 local = position;
  vUv = uv;
  vInstance = float(gl_InstanceID);
  ${local}
  #ifdef USE_INSTANCING
    local = (instanceMatrix * vec4(local, 1.0)).xyz;
  #endif
  vec3 world = (modelMatrix * vec4(local, 1.0)).xyz;
  ${vertex}
  vec4 view = viewMatrix * vec4(world, 1.0);
  vWorld = world;
  vDistance = -view.z;
  gl_Position = projectionMatrix * view;
}
`,
    fragmentShader: /* glsl */ `
${OUTPUTS}
in vec2 vUv;
in vec3 vWorld;
in float vDistance;
flat in float vInstance;
uniform vec3 uFogColor;
uniform vec2 uFogRange;
uniform vec4 uClip;
uniform float uTime, uBoil, uPixel;
${NOISE}
${head}
void main() {
  if (dot(uClip.xyz, vWorld) + uClip.w < 0.0) discard;
  vec3 color = vec3(1.0);
  float alpha = 1.0;
  float glow = 0.0;
  ${options.fragment}
  outColor = vec4(color * alpha, ${additive ? "glow * alpha" : "alpha"});
  outInk = vec4(0.0);
}
`,
  });
}
