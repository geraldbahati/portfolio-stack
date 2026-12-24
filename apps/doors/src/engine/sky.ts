import {
  BackSide,
  Color,
  type ColorRepresentation,
  EqualStencilFunc,
  GLSL3,
  IcosahedronGeometry,
  type IUniform,
  Mesh,
  ShaderMaterial,
} from "three";

import { NOISE, OUTPUTS } from "./glsl";
import type { SpaceLight } from "./ink-material";

interface SkyOptions {
  /** Four colours from straight down to straight up. */
  colors: readonly [
    ColorRepresentation,
    ColorRepresentation,
    ColorRepresentation,
    ColorRepresentation,
  ];
  /** Heights of the two inner colours, as the sine of the elevation. */
  heights?: readonly [number, number];
  stars?: number;
  uniforms?: Record<string, IUniform>;
  head?: string;
  /** Edits `color` and `glow`; `dir` is the view direction. */
  fragment?: string;
}

/** A backdrop that surrounds the viewer. Every space needs one, or closed walls, behind it. */
export function createSky(light: SpaceLight, options: SkyOptions) {
  const [low, midLow, midHigh, high] = options.colors.map((color) => new Color(color));
  const [bottom, top] = options.heights ?? [-0.1, 0.35];
  const material = new ShaderMaterial({
    glslVersion: GLSL3,
    side: BackSide,
    depthWrite: false,
    stencilWrite: true,
    stencilWriteMask: 0,
    stencilFunc: EqualStencilFunc,
    stencilRef: 1,
    uniforms: {
      ...light.uniforms,
      uLow: { value: low },
      uMidLow: { value: midLow },
      uMidHigh: { value: midHigh },
      uHigh: { value: high },
      uHeights: { value: [bottom, top] },
      uStars: { value: options.stars ?? 0 },
      ...options.uniforms,
    },
    vertexShader: /* glsl */ `
out vec3 vDir;
void main() {
  vDir = position;
  vec3 turned = mat3(viewMatrix) * mat3(modelMatrix) * position;
  vec4 clip = projectionMatrix * vec4(turned * 10.0, 1.0);
  gl_Position = vec4(clip.xy, clip.w * 0.99999, clip.w);
}
`,
    fragmentShader: /* glsl */ `
${OUTPUTS}
in vec3 vDir;
uniform vec3 uLow, uMidLow, uMidHigh, uHigh;
uniform float uHeights[2];
uniform float uStars, uTime, uBoil, uPixel, uGrain;
${NOISE}
${options.head ?? ""}
float starField(vec3 dir) {
  vec3 cell = dir * 90.0;
  vec3 id = floor(cell);
  float chance = hash(id.xy + id.z * 17.3);
  vec3 offset = vec3(hash(id.yz + 1.7), hash(id.zx + 5.1), hash(id.xy + 9.4)) * 0.6 + 0.2;
  float size = mix(0.05, 0.16, hash(id.zy + 3.3));
  float twinkle = 0.65 + 0.35 * sin(uTime * (1.0 + chance * 4.0) + chance * 60.0);
  return step(0.965, chance) * smoothstep(size, size * 0.35, length(fract(cell) - offset)) * twinkle;
}
void main() {
  vec3 dir = normalize(vDir);
  float height = dir.y + (hash(floor(gl_FragCoord.xy / uPixel) + uBoil * 5.0) - 0.5) * uGrain * 0.09;
  vec3 color = mix(uLow, uMidLow, smoothstep(-0.9, uHeights[0], height));
  color = mix(color, uMidHigh, smoothstep(uHeights[0], uHeights[1], height));
  color = mix(color, uHigh, smoothstep(uHeights[1], 0.95, height));
  float glow = 0.0;
  if (uStars > 0.0) {
    float star = starField(dir) * uStars * smoothstep(-0.05, 0.4, dir.y);
    color = mix(color, vec3(1.0), star);
    glow = star * 0.7;
  }
  ${options.fragment ?? ""}
  outColor = vec4(color, glow);
  outInk = vec4(0.0);
}
`,
  });
  const sky = new Mesh(new IcosahedronGeometry(1, 3), material);
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  return { mesh: sky, material, colors: { low, midLow, midHigh, high } };
}
