import { type Color, type IUniform, type Vector3, Vector4 } from "three";

/** How many blots of paint there can be at a time. The last of them are thick on every surface. */
export const BLOTS = 14;
export const SPLATS = 3;

const HEAD = /* glsl */ `
#define BLOTS ${BLOTS}
#define THICK ${BLOTS - SPLATS}
uniform vec4 uBlots[BLOTS], uPigments[BLOTS];
uniform vec3 uSills[3], uRoomLight[3];
uniform float uAjar[3];
uniform vec4 uDark;
uniform float uDrawn, uAbsorb;
const vec3 PAPER = vec3(0.984, 0.976, 0.957);
`;

const SURFACE = /* glsl */ `
float ragged = fbm(vec2(vWorld.x * 1.3 + vWorld.y * 1.9, vWorld.z * 1.5 + vWorld.y * 0.8)) - 0.5;
float ahead = uDrawn + vWorld.z - ragged * 2.6;
part *= step(0.0, ahead);

float grey = dot(vTint, vec3(0.3, 0.55, 0.15));
float hue = max(vTint.r, max(vTint.g, vTint.b)) - min(vTint.r, min(vTint.g, vTint.b));
float white = step(hue, 0.02) * step(0.5, grey);
if (white > 0.0) {
  for (int i = 0; i < BLOTS; i++) {
    if (uPigments[i].a < 0.004) continue;
    float takes = i < THICK ? uAbsorb : 0.9;
    float run = uBlots[i].w * (0.7 + takes * 0.7);
    float body = run - distance(vWorld, uBlots[i].xyz) + ragged * min(run, 1.2) * 1.5;
    float wet = smoothstep(0.0, 0.05, body) * uPigments[i].a;
    float rim = 1.0 - smoothstep(0.02, 0.35, body);
    float dense = takes * clamp(0.84 + ragged * 0.55 + rim * 0.3, 0.0, 1.0);
    albedo = mix(albedo, mix(vec3(1.0), uPigments[i].rgb, dense) * (1.0 - rim * 0.07), wet);
  }
}
`;

const FINISH = /* glsl */ `
vec3 shine = vec3(0.0);
for (int i = 0; i < 3; i++) {
  float away = distance(vWorld.xz, uSills[i].xz);
  shine += uRoomLight[i] * baked.b * uAjar[i] * (1.0 - smoothstep(2.2, 4.6, away));
}
float beam = max(shine.r, max(shine.g, shine.b));
color = mix(color, mix(albedo, vec3(1.0), 0.4) * shine / max(beam, 0.001), smoothstep(0.03, 0.8, beam));

float night = smoothstep(0.0, 0.2, uDark.w - distance(vWorld, uDark.xyz) + ragged * 1.2);
if (night > 0.0 && unlit < 0.5) {
  float level = dot(color, vec3(0.3, 0.55, 0.15));
  vec3 pure = (albedo - min(albedo.r, min(albedo.g, albedo.b))) / max(chroma, 0.001);
  vec3 blue = vec3(0.12, 0.11, 0.19) * (0.25 + 0.95 * level);
  vec3 dim = mix(blue + pure * min(chroma, 0.35) * 0.9, color * 0.78, smoothstep(0.3, 0.6, chroma));
  dim = mix(dim, vec3(0.93, 0.92, 0.96), step(vPart, 0.001) * step(grey, 0.3) * step(hue, 0.12));
  color = mix(color, dim + shine * 0.5, night);
  part *= night > 0.5 ? -1.0 : 1.0;
}
color = mix(PAPER, color, smoothstep(0.6, 1.8, ahead));
`;

/** What the surfaces of the hallway share: how far they have been drawn, painted and darkened. */
export function createHallwayInk(sills: readonly Vector3[], roomLight: readonly Color[]) {
  const fill = () => Array.from({ length: BLOTS }, () => new Vector4(0, 0, 0, 0));
  const blots = fill();
  const pigments = fill();
  const ajar = [0, 0, 0];
  const dark = new Vector4(0, 0, 0, -9);
  const drawn: IUniform<number> = { value: 99 };
  const uniforms: Record<string, IUniform> = {
    uBlots: { value: blots },
    uPigments: { value: pigments },
    uSills: { value: sills },
    uRoomLight: { value: roomLight },
    uAjar: { value: ajar },
    uDark: { value: dark },
    uDrawn: drawn,
  };
  return {
    /** Where paint has been put, and how far it has run. */
    blots,
    /** Its colours, and how much of them there is. */
    pigments,
    /** How much light each door lets through. */
    ajar,
    /** Where the light has gone out, and how far around. */
    dark,
    /** Metres from the entrance up to which there are lines. */
    drawn,
    /** A surface that takes on so much paint, from 0 to 1. */
    surface: (absorb: number) => ({
      head: HEAD,
      surface: SURFACE,
      finish: FINISH,
      uniforms: { ...uniforms, uAbsorb: { value: absorb } },
    }),
  };
}

export type HallwayInk = ReturnType<typeof createHallwayInk>;
