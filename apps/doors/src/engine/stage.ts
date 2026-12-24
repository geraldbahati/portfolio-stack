import {
  type BufferGeometry,
  type Camera,
  Color,
  ColorManagement,
  type ColorRepresentation,
  GLSL3,
  HalfFloatType,
  InstancedMesh,
  type IUniform,
  LinearFilter,
  LinearSRGBColorSpace,
  Matrix4,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  type PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";

import { restoreLightMaps } from "./assets";
import { NOISE } from "./glsl";
import { clamp } from "./math";
import { type Portal, PortalCutter } from "./portal";
import type { Space } from "./types";

// The palette is authored as final display colours, so nothing converts between colour spaces.
ColorManagement.enabled = false;

const BLOOM_LEVELS = 3;
const BOIL_RATE = 8;

interface View {
  space: Space;
  camera: PerspectiveCamera;
}

interface FarView extends View {
  portal: Portal;
}

const FULLSCREEN = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const COMPOSITE = /* glsl */ `
layout(location = 0) out highp vec4 outColor;
in vec2 vUv;
uniform sampler2D uColorMap, uInkMap, uBloomMap;
uniform vec2 uTexel;
uniform vec4 uWash;
uniform float uPixel, uSeed, uWobble, uRush, uVignette, uTime;
${NOISE}

vec3 smear(vec2 uv) {
  if (uRush < 0.002) return texture(uColorMap, uv).rgb;
  vec2 pull = (uv - 0.5) * uRush * 0.16;
  float offset = hash(gl_FragCoord.xy + uSeed);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 6; i++) sum += texture(uColorMap, uv - pull * (float(i) + offset) / 6.0).rgb;
  return sum / 6.0;
}

float inkLine(vec2 uv, out float front) {
  vec4 c = texture(uInkMap, uv);
  c.z = abs(c.z);
  float distance = 1.0 / max(c.z, 0.0005);
  float weight = mix(1.0, 0.55, smoothstep(6.0, 34.0, distance)) * uPixel;
  vec2 inner = uTexel * 0.75 * weight;
  vec2 outer = uTexel * 1.35 * weight;

  vec4 a = texture(uInkMap, uv + inner);
  vec4 b = texture(uInkMap, uv - inner);
  vec4 d = texture(uInkMap, uv + vec2(inner.x, -inner.y));
  vec4 e = texture(uInkMap, uv + vec2(-inner.x, inner.y));
  float l = abs(texture(uInkMap, uv - vec2(outer.x, 0.0)).z);
  float r = abs(texture(uInkMap, uv + vec2(outer.x, 0.0)).z);
  float t = abs(texture(uInkMap, uv + vec2(0.0, outer.y)).z);
  float m = abs(texture(uInkMap, uv - vec2(0.0, outer.y)).z);

  float nearest = max(max(max(l, r), max(t, m)), c.z);
  float bend = max(abs(l + r - 2.0 * c.z), abs(t + m - 2.0 * c.z)) / max(nearest, 0.0005);
  float silhouette = smoothstep(0.018, 0.05, bend);

  float crease = max(dot(a.xy - b.xy, a.xy - b.xy), dot(d.xy - e.xy, d.xy - e.xy));
  crease = smoothstep(0.03, 0.22, crease) * 0.85;

  vec4 ids = abs(vec4(a.w, b.w, d.w, e.w) - c.w);
  float seam = step(0.0025, max(max(ids.x, ids.y), max(ids.z, ids.w))) * 0.7;

  // Lettering has no part of its own, so it stays crisp instead of being outlined.
  float plain = min(min(abs(a.w), abs(b.w)), min(abs(d.w), abs(e.w)));
  float interior = max(crease, seam) * step(0.001, plain);
  interior *= 1.0 - smoothstep(16.0, 46.0, distance);
  front = c.w;
  if (l > c.z * 1.02) front = texture(uInkMap, uv - vec2(outer.x, 0.0)).w;
  if (r > c.z * 1.02) front = texture(uInkMap, uv + vec2(outer.x, 0.0)).w;
  if (t > c.z * 1.02) front = texture(uInkMap, uv + vec2(0.0, outer.y)).w;
  if (m > c.z * 1.02) front = texture(uInkMap, uv - vec2(0.0, outer.y)).w;
  float reach = 1.0 - smoothstep(60.0, 130.0, 1.0 / max(nearest, 0.0005)) * 0.75;
  return max(silhouette, interior) * reach * step(0.001, abs(front));
}

void main() {
  vec2 drift = vec2(valueNoise(vUv * 26.0 + uSeed), valueNoise(vUv * 26.0 + uSeed + 41.0)) - 0.5;
  drift += (vec2(valueNoise(vUv * 95.0 + uSeed * 1.7), valueNoise(vUv * 95.0 - uSeed)) - 0.5) * 0.5;
  vec2 inkUv = vUv + drift * uTexel * uWobble * uPixel;

  vec3 color = smear(vUv);
  float front;
  float line = inkLine(inkUv, front);
  line *= mix(0.72, 1.0, valueNoise(gl_FragCoord.xy / uPixel * 0.45 + uSeed));
  vec3 dark = color * color * 0.16 + vec3(0.035, 0.03, 0.055);
  vec3 chalk = vec3(0.86, 0.88, 0.95) * (0.32 + color * 1.2);
  color = mix(color, front < 0.0 ? chalk : dark, clamp(line, 0.0, 1.0) * (1.0 - uRush * 0.7));

  vec3 bloom = texture(uBloomMap, vUv).rgb;
  color = 1.0 - (1.0 - clamp(color, 0.0, 1.0)) * (1.0 - clamp(bloom, 0.0, 1.0));

  vec2 grainPoint = gl_FragCoord.xy / uPixel;
  float fibre = valueNoise(grainPoint * vec2(0.31, 0.09)) * 0.5 + valueNoise(grainPoint * 0.8) * 0.5;
  color *= 1.0 + (fibre - 0.5) * 0.034;

  vec2 centred = (vUv - 0.5) * vec2(1.0, 0.86);
  color *= 1.0 - uVignette * vec3(0.85, 1.0, 1.1) * smoothstep(0.36, 0.95, length(centred) * 1.25);
  color = mix(color, uWash.rgb, uWash.a);
  // Smoothing gives small print teeth, so on lettered surfaces it only gets to see the ink lines.
  bool lettered = texture(uInkMap, vUv).z < 0.0;
  outColor = vec4(color, lettered ? 1.0 - line : dot(color, vec3(0.299, 0.587, 0.114)));
}
`;

/** Compact FXAA: smooths the one-pixel stairs that edge detection leaves behind. */
const SMOOTH = /* glsl */ `
layout(location = 0) out highp vec4 outColor;
in vec2 vUv;
uniform sampler2D uMap;
uniform vec2 uTexel;
void main() {
  float nw = texture(uMap, vUv - uTexel).a;
  float ne = texture(uMap, vUv + vec2(uTexel.x, -uTexel.y)).a;
  float sw = texture(uMap, vUv + vec2(-uTexel.x, uTexel.y)).a;
  float se = texture(uMap, vUv + uTexel).a;
  vec4 centre = texture(uMap, vUv);
  float low = min(centre.a, min(min(nw, ne), min(sw, se)));
  float high = max(centre.a, max(max(nw, ne), max(sw, se)));
  vec2 dir = vec2((sw + se) - (nw + ne), (nw + sw) - (ne + se));
  float reduce = max((nw + ne + sw + se) * 0.03125, 0.0078125);
  float scale = 1.0 / (min(abs(dir.x), abs(dir.y)) + reduce);
  dir = clamp(dir * scale, vec2(-8.0), vec2(8.0)) * uTexel;
  vec4 near = 0.5 * (texture(uMap, vUv - dir / 6.0) + texture(uMap, vUv + dir / 6.0));
  vec4 wide = near * 0.5 + 0.25 * (texture(uMap, vUv - dir * 0.5) + texture(uMap, vUv + dir * 0.5));
  outColor = vec4(wide.a < low || wide.a > high ? near.rgb : wide.rgb, 1.0);
}
`;

const BRIGHT = /* glsl */ `
layout(location = 0) out highp vec4 outColor;
in vec2 vUv;
uniform sampler2D uMap;
uniform vec2 uTexel;
void main() {
  vec3 sum = vec3(0.0);
  for (int y = -1; y <= 1; y += 2) for (int x = -1; x <= 1; x += 2) {
    vec4 texel = texture(uMap, vUv + vec2(x, y) * uTexel);
    sum += texel.rgb * texel.a;
  }
  outColor = vec4(sum * 0.25, 1.0);
}
`;

const SHRINK = /* glsl */ `
layout(location = 0) out highp vec4 outColor;
in vec2 vUv;
uniform sampler2D uMap;
uniform vec2 uTexel;
void main() {
  vec3 sum = texture(uMap, vUv).rgb * 4.0;
  sum += texture(uMap, vUv - uTexel).rgb + texture(uMap, vUv + uTexel).rgb;
  sum += texture(uMap, vUv + vec2(uTexel.x, -uTexel.y)).rgb;
  sum += texture(uMap, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
  outColor = vec4(sum / 8.0, 1.0);
}
`;

const SPREAD = /* glsl */ `
layout(location = 0) out highp vec4 outColor;
in vec2 vUv;
uniform sampler2D uMap, uBase;
uniform vec2 uTexel;
uniform float uGain;
void main() {
  vec3 sum = texture(uMap, vUv + vec2(-uTexel.x * 2.0, 0.0)).rgb;
  sum += texture(uMap, vUv + vec2(uTexel.x * 2.0, 0.0)).rgb;
  sum += texture(uMap, vUv + vec2(0.0, uTexel.y * 2.0)).rgb;
  sum += texture(uMap, vUv - vec2(0.0, uTexel.y * 2.0)).rgb;
  sum += 2.0 * texture(uMap, vUv + uTexel).rgb;
  sum += 2.0 * texture(uMap, vUv - uTexel).rgb;
  sum += 2.0 * texture(uMap, vUv + vec2(uTexel.x, -uTexel.y)).rgb;
  sum += 2.0 * texture(uMap, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
  outColor = vec4(sum / 12.0 * uGain + texture(uBase, vUv).rgb, 1.0);
}
`;

function pass(fragmentShader: string, uniforms: Record<string, IUniform>) {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: FULLSCREEN,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
  });
}

function createGBuffer() {
  const target = new WebGLRenderTarget(4, 4, {
    count: 2,
    stencilBuffer: true,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
  });
  const ink = target.textures[1];
  if (ink) {
    ink.type = HalfFloatType;
    ink.minFilter = NearestFilter;
    ink.magFilter = NearestFilter;
  }
  return target;
}

const flatTarget = () => new WebGLRenderTarget(4, 4, { depthBuffer: false });

/** Draws spaces into the G-buffer, then turns it into an ink drawing. */
export class Stage {
  readonly renderer: WebGLRenderer;
  /** Radial smear for moments of speed, 0..1. */
  rush = 0;
  /** Line wobble in pixels. 0 holds the drawing still. */
  wobble = 1.5;
  vignette = 0.09;
  /** Everything that is not part of a space has been compiled and drawn once. */
  readonly ready: Promise<unknown>;

  private readonly wash = new Vector4(1, 1, 1, 0);
  private readonly gbuffer = createGBuffer();
  private readonly canvasTarget = flatTarget();
  private readonly bloomTargets = Array.from({ length: BLOOM_LEVELS }, flatTarget);
  private readonly bloomSpread = Array.from({ length: BLOOM_LEVELS - 1 }, flatTarget);
  private readonly cutter = new PortalCutter();
  private readonly view = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad = new Mesh(new PlaneGeometry(2, 2));
  private scale = 1;
  private readonly composite = pass(COMPOSITE, {
    uColorMap: { value: this.gbuffer.textures[0] },
    uInkMap: { value: this.gbuffer.textures[1] },
    uBloomMap: { value: null },
    uTexel: { value: new Vector2() },
    uWash: { value: this.wash },
    uPixel: { value: 1 },
    uSeed: { value: 0 },
    uWobble: { value: 0 },
    uRush: { value: 0 },
    uVignette: { value: 0 },
    uTime: { value: 0 },
  });
  private readonly smoothing = pass(SMOOTH, {
    uMap: { value: this.canvasTarget.texture },
    uTexel: { value: new Vector2() },
  });
  private readonly bright = pass(BRIGHT, {
    uMap: { value: this.gbuffer.textures[0] },
    uTexel: { value: new Vector2() },
  });
  private readonly shrink = pass(SHRINK, {
    uMap: { value: null },
    uTexel: { value: new Vector2() },
  });
  private readonly spread = pass(SPREAD, {
    uMap: { value: null },
    uBase: { value: null },
    uTexel: { value: new Vector2() },
    uGain: { value: 1 },
  });

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.autoClear = false;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.info.autoReset = false;
    // Every question about a shader holds up the page until the driver has caught up.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.quad.frustumCulled = false;
    canvas.addEventListener("webglcontextlost", () => void restoreLightMaps());

    const passes = new Scene();
    for (const material of [
      this.composite,
      this.smoothing,
      this.bright,
      this.shrink,
      this.spread,
    ]) {
      passes.add(new Mesh(this.quad.geometry, material));
    }
    this.ready = Promise.all([
      this.rehearse(passes, this.view, this.bloomTargets[0]),
      this.rehearse(this.cutter.scene, this.view),
    ]);
  }

  /** Covers the frame with a flat colour. Transitions use it for the moment of crossing. */
  setWash(color: ColorRepresentation, amount: number) {
    const { r, g, b } = washColor.set(color);
    this.wash.set(r, g, b, amount);
  }

  resize(width: number, height: number, pixelRatio: number) {
    this.scale = pixelRatio;
    const w = Math.max(2, Math.round(width * pixelRatio));
    const h = Math.max(2, Math.round(height * pixelRatio));
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.gbuffer.setSize(w, h);
    this.canvasTarget.setSize(w, h);
    this.bloomTargets.forEach((target, level) => {
      target.setSize(Math.max(2, w >> (level + 2)), Math.max(2, h >> (level + 2)));
    });
    this.bloomSpread.forEach((target, level) => {
      target.setSize(Math.max(2, w >> (level + 2)), Math.max(2, h >> (level + 2)));
    });
  }

  render(near: View, far: FarView | null, time: number) {
    const { renderer } = this;
    const stencil = renderer.state.buffers.stencil;
    renderer.info.reset();
    renderer.setRenderTarget(this.gbuffer);

    this.prepare(near.space, time);
    near.space.light.clip.set(0, 0, 0, 1);
    stencil.setClear(1);
    renderer.clear();
    renderer.render(near.space.scene, near.camera);

    if (far) {
      this.prepare(far.space, time);
      const opening = this.cutter.prepare(far.portal, near.camera);
      stencil.setClear(0);
      renderer.clear(false, false, true);
      renderer.render(opening, near.camera);
      renderer.render(far.space.scene, far.camera);
    }

    this.finish(time);
  }

  /**
   * Gets a scene ready to draw. Drivers finish a shader, and take in a model, only when it is first
   * drawn, so everything is drawn once out of sight, with at most one new shader per frame.
   */
  async rehearse(scene: Scene, camera: Camera, target = this.gbuffer) {
    await this.renderer.compileAsync(scene, camera);
    const meshes: Mesh<BufferGeometry, ShaderMaterial>[] = [];
    scene.traverse((object) => {
      if (object instanceof Mesh && object.material instanceof ShaderMaterial) meshes.push(object);
    });
    const shaders = new Set<string>();
    for (const mesh of meshes) {
      const { material, geometry, visible, frustumCulled } = mesh;
      const layout = Object.keys(geometry.attributes);
      const shader = [material.uuid, mesh instanceof InstancedMesh, ...layout].join();
      if (!shaders.has(shader)) {
        shaders.add(shader);
        await new Promise(requestAnimationFrame);
      }
      mesh.visible = true;
      mesh.frustumCulled = false;
      this.renderer.setRenderTarget(target);
      this.renderer.render(mesh, camera);
      mesh.visible = visible;
      mesh.frustumCulled = frustumCulled;
    }
  }

  private prepare(space: Space, time: number) {
    const { uTime, uBoil, uPixel } = space.light.uniforms;
    if (uTime) uTime.value = time;
    if (uBoil) uBoil.value = this.wobble === 0 ? 0 : Math.floor(time * BOIL_RATE) % 64;
    if (uPixel) uPixel.value = Math.max(1, this.scale * 0.9);
  }

  private finish(time: number) {
    const { width, height } = this.gbuffer;
    const texel = (target: WebGLRenderTarget) => [1 / target.width, 1 / target.height] as const;

    this.bright.uniforms.uTexel?.value.set(1 / width, 1 / height);
    this.draw(this.bright, this.bloomTargets[0] ?? null);
    for (let level = 1; level < BLOOM_LEVELS; level++) {
      const source = this.bloomTargets[level - 1] as WebGLRenderTarget;
      this.assign(this.shrink, { uMap: source.texture });
      this.shrink.uniforms.uTexel?.value.set(...texel(source));
      this.draw(this.shrink, this.bloomTargets[level] ?? null);
    }
    let glow = this.bloomTargets[BLOOM_LEVELS - 1] as WebGLRenderTarget;
    for (let level = BLOOM_LEVELS - 2; level >= 0; level--) {
      const target = this.bloomSpread[level] as WebGLRenderTarget;
      this.assign(this.spread, {
        uMap: glow.texture,
        uBase: this.bloomTargets[level]?.texture,
        uGain: 0.9,
      });
      this.spread.uniforms.uTexel?.value.set(...texel(glow));
      this.draw(this.spread, target);
      glow = target;
    }

    this.assign(this.composite, {
      uBloomMap: glow.texture,
      uPixel: Math.max(1, this.scale),
      uSeed: this.wobble === 0 ? 3 : Math.floor(time * BOIL_RATE) % 32,
      uWobble: this.wobble,
      uRush: clamp(this.rush),
      uVignette: this.vignette,
      uTime: time,
    });
    this.composite.uniforms.uTexel?.value.set(1 / width, 1 / height);
    this.draw(this.composite, this.canvasTarget);

    this.smoothing.uniforms.uTexel?.value.set(1 / width, 1 / height);
    this.draw(this.smoothing, null);
  }

  private assign(material: ShaderMaterial, values: Record<string, unknown>) {
    for (const [name, value] of Object.entries(values)) {
      const uniform = material.uniforms[name];
      if (uniform) uniform.value = value;
    }
  }

  private draw(material: ShaderMaterial, target: WebGLRenderTarget | null) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quad, this.view);
  }

  dispose() {
    this.cutter.dispose();
    for (const target of [
      this.gbuffer,
      this.canvasTarget,
      ...this.bloomTargets,
      ...this.bloomSpread,
    ]) {
      target.dispose();
    }
    for (const material of [
      this.composite,
      this.smoothing,
      this.bright,
      this.shrink,
      this.spread,
    ]) {
      material.dispose();
    }
    this.quad.geometry.dispose();
    this.renderer.dispose();
  }
}

const washColor = new Color();
const carry = new Matrix4();

/** Places the far camera so both sides of a doorway line up exactly. */
export function placeFarCamera(
  far: PerspectiveCamera,
  near: PerspectiveCamera,
  entry: Portal,
  exit: Portal,
) {
  entry.through(exit, carry);
  far.projectionMatrix.copy(near.projectionMatrix);
  far.projectionMatrixInverse.copy(near.projectionMatrixInverse);
  far.matrixAutoUpdate = false;
  far.matrix.multiplyMatrices(carry, near.matrixWorld);
  far.matrix.decompose(far.position, far.quaternion, far.scale);
  far.updateMatrixWorld(true);
}
