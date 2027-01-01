import { type IUniform, Vector3 } from "three";

import type { Pose } from "../engine/rail";

// Raggedness of the edges as a share of the picture, and lobes per metre.
const TORN = 0.16;
const LOBES = 0.34;

/**
 * `inside` tells how far a view direction is inside the ink and the paint, relative to the
 * raggedness of their edges. `sight` is that direction on a plane one metre away.
 */
const HEAD = /* glsl */ `
uniform vec3 uStand;
uniform vec3 uBare;
const vec3 PAPER = vec3(0.984, 0.976, 0.957);
const vec3 INK = vec3(0.17, 0.15, 0.21);

vec2 inside(vec2 sight) {
  vec2 spot = sight * uStand.z;
  float lobes = fbm(spot * ${LOBES} + 3.1) - 0.47;
  float teeth = valueNoise(spot * ${LOBES * 7} + 9.0) - 0.5;
  float away = length(spot * vec2(0.62, 1.0));
  return (away - uBare.xy) / uBare.z + lobes * vec2(1.6, 2.7) + teeth * 0.24;
}

/** Paint is thick where it ends, and there is less of it further in. */
vec3 painted(vec3 bare, vec3 paint, float depth) {
  float rim = 1.0 - smoothstep(0.0, 0.45, depth);
  return mix(bare, mix(paint, paint * paint, rim * 0.4), smoothstep(0.0, 0.05, depth));
}
`;

const SURFACE = /* glsl */ `
if (uBare.y > 0.0) {
  vec2 depth = inside((vWorld.xy - uStand.xy) / max(vDistance, 0.01));
  float light = level + speck * 0.6;
  vec3 tone = mix(vec3(0.769, 0.737, 0.706), vec3(0.867, 0.839, 0.8), smoothstep(0.08, 0.5, light));
  tone = mix(tone, vec3(0.965, 0.955, 0.93), smoothstep(0.5, 0.94, light));
  // Nobody has drawn the lines on the road.
  float marked = step(-0.139, vWorld.y) * step(vWorld.y, -0.12);
  tone = mix(tone, vec3(0.965, 0.955, 0.93), marked);
  vec3 drawn = mix(INK, tone, smoothstep(0.16, 0.2, dot(albedo, vec3(0.3, 0.55, 0.15))));
  float dry = step(depth.y, 0.0);
  color = painted(mix(PAPER, drawn, smoothstep(0.0, 0.3, depth.x)), color, depth.y);
  glow *= 1.0 - dry;
  part *= step(0.0, depth.x) * (1.0 - dry * step(vWorld.y, -0.12));
}
`;

const SKY = /* glsl */ `
if (uBare.y > 0.0) {
  float depth = inside(dir.xy / max(-dir.z, 0.02)).y;
  color = painted(PAPER, color, depth);
  glow *= step(0.0, depth);
}
`;

/**
 * Leaves the street unfinished around the front door: the paint ends first, then the ink, until
 * only paper is left.
 */
export function createPaper() {
  /** Position of the camera, with z as the distance to the door. */
  const stand = new Vector3(0, 0, 1);
  /** Radius without ink, radius without paint, and raggedness, in metres. */
  const bare = new Vector3(0, 0, 1);
  const uniforms: Record<string, IUniform> = { uStand: { value: stand }, uBare: { value: bare } };
  return {
    uniforms,
    head: HEAD,
    surface: SURFACE,
    sky: SKY,
    /** `undrawn` and `unpainted` are shares of the picture. */
    lay(
      { position, fov }: Pose,
      door: Vector3,
      aspect: number,
      undrawn: number,
      unpainted: number,
    ) {
      const away = position.z - door.z;
      const corner = away * Math.tan((fov * Math.PI) / 360) * Math.hypot(0.62 * aspect, 1);
      stand.set(position.x, position.y, away);
      bare.set(undrawn, unpainted, TORN).multiplyScalar(corner);
    },
  };
}
