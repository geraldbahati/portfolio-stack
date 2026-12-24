import {
  BackSide,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
} from "three";

import { createInkMaterial, createOverlayMaterial, type SpaceLight } from "../engine/ink-material";
import { lerp } from "../engine/math";
import type { Cast, FilmLibrary } from "./cinema-film";

export const SCREEN_WIDTH = 9;
const SCREEN_HEIGHT = 5.0625;
/** Black space between two pictures on the film, as a share of a picture's height. */
const GAP = 0.09;
const STRIP_WIDTH = 0.86;

const PICTURE = /* glsl */ `
#define GAP ${GAP}
uniform sampler2D uUpper, uLower, uMoving, uCount;
uniform vec2 uKinds;
uniform vec2 uCover, uPlaying;
uniform float uRoll, uBlur, uCountdown;

vec3 leader(vec2 uv) {
  vec2 p = (uv - 0.5) * vec2(16.0 / 9.0, 1.0);
  float turn = fract(atan(p.x, p.y) / 6.28318 + 1.0);
  float sweep = fract(uCountdown);
  float reach = length(p);
  vec3 color = turn < sweep ? vec3(0.95, 0.72, 0.5) : vec3(0.97, 0.925, 0.81);
  float line = smoothstep(0.007, 0.004, abs(reach - 0.41));
  line = max(line, smoothstep(0.007, 0.004, abs(reach - 0.355)));
  line = max(line, smoothstep(0.004, 0.002, min(abs(p.x), abs(p.y))));
  vec2 hand = vec2(sin(sweep * 6.28318), cos(sweep * 6.28318));
  float beside = abs(p.x * hand.y - p.y * hand.x);
  line = max(line, smoothstep(0.006, 0.003, beside) * step(0.0, dot(p, hand)));
  vec2 digit = p / 0.62 + 0.5;
  if (all(greaterThan(digit, vec2(0.0))) && all(lessThan(digit, vec2(1.0)))) {
    float column = clamp(floor(uCountdown), 0.0, 2.0);
    line = max(line, texture(uCount, vec2((digit.x + column) / 3.0, digit.y)).a);
  }
  return mix(color, vec3(0.11, 0.09, 0.19), line);
}

/** kind: 0 the countdown, 1 a film, 2 a plain card. */
vec3 picture(float kind, sampler2D map, vec2 uv, float moving) {
  if (kind < 0.5) return leader(uv);
  vec3 color = texture(map, uv).rgb;
  if (kind > 1.5 || moving == 0.0) return color;
  return mix(color, texture(uMoving, (uv - 0.5) * uCover + 0.5).rgb, moving);
}

vec3 screen(vec2 uv) {
  float y = uv.y - uRoll * (1.0 + GAP);
  if (y >= 0.0) return picture(uKinds.x, uUpper, vec2(uv.x, y), uPlaying.x);
  if (y <= -GAP) return picture(uKinds.y, uLower, vec2(uv.x, y + 1.0 + GAP), uPlaying.y);
  return vec3(0.07, 0.05, 0.11);
}

/** What an eye sees of a film that is being wound on. */
vec3 blurred(vec2 uv, float start) {
  if (uBlur < 0.002) return screen(uv);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 8; i++) sum += screen(uv + vec2(0.0, ((float(i) + start) / 8.0 - 0.5) * uBlur));
  return sum / 8.0;
}
`;

const BEAM = /* glsl */ `
#define GAP ${GAP}
uniform sampler2D uUpper, uLower;
uniform vec2 uKinds;
uniform vec3 uLens, uCorner, uAcross, uUpward, uCast;
uniform vec4 uWalls[5];
uniform float uRoll, uStrength;

vec3 thrown(vec2 uv) {
  float y = uv.y - uRoll * (1.0 + GAP);
  bool upper = y >= 0.0;
  if (y < 0.0 && y > -GAP) return vec3(0.0);
  float kind = upper ? uKinds.x : uKinds.y;
  if (kind < 0.5) return vec3(0.97, 0.88, 0.7);
  vec2 at = vec2(uv.x, upper ? y : y + 1.0 + GAP);
  return upper ? textureLod(uUpper, at, 5.0).rgb : textureLod(uLower, at, 5.0).rgb;
}
`;

const wall = (a: Vector3, b: Vector3, c: Vector3, inside: Vector3) => {
  const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
  if (inside.clone().sub(a).dot(normal) < 0) normal.negate();
  return new Vector4(normal.x, normal.y, normal.z, -normal.dot(a));
};

/** The screen, and the light on its way to it. Both show the same strip of film. */
export function createProjection(
  library: FilmLibrary,
  light: SpaceLight,
  screenAt: Object3D,
  lensAt: Object3D,
  detail: number,
) {
  const shared = {
    uUpper: { value: library.ending as Texture },
    uLower: { value: library.ending as Texture },
    uKinds: { value: new Vector2(0, 0) },
    uRoll: { value: 0 },
  };
  const screenMaterial = createInkMaterial({
    light,
    unlit: 1,
    part: 0,
    glow: 0.16,
    uniforms: {
      ...shared,
      uMoving: { value: library.blank as Texture },
      uCount: { value: library.count },
      uCover: { value: new Vector2(1, 1) },
      uPlaying: { value: new Vector2() },
      uBlur: { value: 0 },
      uCountdown: { value: 0 },
    },
    head: PICTURE,
    surface: /* glsl */ `
      vec2 weave = vec2(hash(vec2(uBoil, 1.0)) - 0.5, hash(vec2(uBoil, 2.0)) - 0.5) * 0.0011;
      vec2 seat = vUv - 0.5;
      albedo = blurred(vUv + weave, hash(gl_FragCoord.xy + uBoil)) * (1.04 - dot(seat, seat) * 0.34);
      glow *= smoothstep(0.35, 1.0, dot(albedo, vec3(0.35, 0.5, 0.15)));
      lettered = true;
    `,
  });
  const screen = new Mesh(new PlaneGeometry(SCREEN_WIDTH, SCREEN_HEIGHT), screenMaterial);
  screen.position.setFromMatrixPosition(screenAt.matrixWorld);
  screen.quaternion.setFromRotationMatrix(screenAt.matrixWorld);
  screen.updateMatrixWorld(true);

  const corner = (x: number, y: number) =>
    screen.localToWorld(new Vector3((x * SCREEN_WIDTH) / 2, (y * SCREEN_HEIGHT) / 2, 0));
  const lens = new Vector3().setFromMatrixPosition(lensAt.matrixWorld);
  const corners = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)] as const;
  const [low, right, high, left] = corners;
  const middle = lens.clone().lerp(screen.position, 0.5);
  const sides = corners.map((from, index) => {
    const to = corners[(index + 1) % 4] as Vector3;
    return { from, to, plane: wall(lens, from, to, middle) };
  });

  const cast: Cast = { color: new Color(), level: 1 };
  const beamGeometry = new BufferGeometry();
  beamGeometry.setAttribute(
    "position",
    new Float32BufferAttribute(
      sides.flatMap(({ from, to }) => [lens, from, to].flatMap((point) => point.toArray())),
      3,
    ),
  );
  beamGeometry.setAttribute("uv", new Float32BufferAttribute(new Array(24).fill(0), 2));
  const beam = new Mesh(
    beamGeometry,
    createOverlayMaterial({
      light,
      additive: true,
      side: BackSide,
      uniforms: {
        ...shared,
        uLens: { value: lens },
        uCorner: { value: low },
        uAcross: {
          value: right
            .clone()
            .sub(low)
            .divideScalar(SCREEN_WIDTH ** 2),
        },
        uUpward: {
          value: left
            .clone()
            .sub(low)
            .divideScalar(SCREEN_HEIGHT ** 2),
        },
        uWalls: { value: [...sides.map(({ plane }) => plane), wall(low, right, high, middle)] },
        uCast: { value: cast.color },
        uStrength: { value: 1 },
      },
      head: BEAM,
      fragment: /* glsl */ `
        vec3 toward = normalize(vWorld - cameraPosition);
        float enter = 0.0;
        float leave = 1e4;
        for (int i = 0; i < 5; i++) {
          float along = dot(uWalls[i].xyz, toward);
          float gap = dot(uWalls[i].xyz, cameraPosition) + uWalls[i].w;
          if (along > 1e-5) enter = max(enter, -gap / along);
          else if (along < -1e-5) leave = min(leave, -gap / along);
        }
        float stride = max(0.0, leave - enter) / float(STEPS);
        float start = hash(gl_FragCoord.xy + uBoil * 3.1);
        float depth = dot(uCorner - uLens, uWalls[4].xyz);
        color = vec3(0.0);
        for (int i = 0; i < STEPS; i++) {
          vec3 at = cameraPosition + toward * (enter + (float(i) + start) * stride);
          vec3 ray = at - uLens;
          float share = clamp(dot(ray, uWalls[4].xyz) / depth, 0.02, 1.0);
          vec3 hit = uLens + ray / share - uCorner;
          vec2 uv = vec2(dot(hit, uAcross) * ${SCREEN_WIDTH.toFixed(2)}, dot(hit, uUpward) * ${SCREEN_HEIGHT.toFixed(4)});
          float haze = 0.55 + 0.75 * valueNoise(at.xz * 0.8 + vec2(uTime * 0.12, at.y - uTime * 0.05));
          vec3 beamColor = mix(uCast, thrown(uv) * 1.25, 0.7);
          color += beamColor * haze * mix(1.0, 0.16, share);
        }
        float head = dot(toward, uWalls[4].xyz);
        color *= stride * uStrength * 0.085 * (1.0 - 0.72 * head * head);
        color = color / (1.0 + color * 0.9);
        glow = 0.25;
      `,
    }),
  );
  beam.material.defines = { STEPS: detail === 0 ? 5 : 12 };
  beam.frustumCulled = false;
  beam.renderOrder = 6;

  const { uniforms } = screenMaterial;
  const strength = beam.material.uniforms.uStrength;
  const { prints } = library;
  const last = prints.length + 1;

  const load = (frame: number, map: string) => {
    const print = prints[frame - 1];
    if (uniforms[map])
      uniforms[map].value = print ? (print.poster ?? library.blank) : library.ending;
    if (frame === 0) return 0;
    return frame === last ? 2 : 1;
  };

  const castOf = (frame: number) => prints[frame - 1]?.cast ?? library.cardCast;

  return {
    screen,
    beam,
    /** The light the picture throws into the room. */
    cast,
    /**
     * Winds the film to a position. 0 is the countdown, then one step per film, then the end card.
     * `blur` is the share of a picture that passes in the blink of an eye. `countdown` runs from 0
     * to 3.
     */
    wind(position: number, blur: number, countdown: number) {
      const upper = Math.min(Math.floor(position), last);
      const lower = Math.min(upper + 1, last);
      const roll = position - upper;
      shared.uKinds.value.set(load(upper, "uUpper"), load(lower, "uLower"));
      shared.uRoll.value = roll;
      if (uniforms.uCountdown) uniforms.uCountdown.value = Math.min(countdown, 2.999);
      const { moving, playing, playingIndex } = library;
      const shown = (frame: number) => (playingIndex === frame - 1 ? playing : 0);
      uniforms.uPlaying?.value.set(shown(upper), shown(lower));
      if (uniforms.uMoving) uniforms.uMoving.value = playing > 0 ? moving : library.blank;
      if (uniforms.uBlur) uniforms.uBlur.value = blur;
      const ratio = library.aspect / (16 / 9);
      uniforms.uCover?.value.set(Math.min(1, 1 / ratio), Math.min(1, ratio));

      const above = castOf(upper);
      const below = castOf(lower);
      cast.color.lerpColors(above.color, below.color, roll);
      cast.level = lerp(above.level, below.level, roll);
    },
    set brightness(value: number) {
      if (strength) strength.value = value;
    },
    dispose() {
      screen.geometry.dispose();
      screenMaterial.dispose();
      beamGeometry.dispose();
      beam.material.dispose();
    },
  };
}

/** The end of the reel has come loose and winds around the wreck. Scrolling pulls it through. */
export function createLooseFilm(library: FilmLibrary, light: SpaceLight, path: Vector3[]) {
  const curve = new CatmullRomCurve3(path, false, "centripetal");
  const segments = 320;
  const length = curve.getLength();
  const points = curve.getSpacedPoints(segments);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const tangent = new Vector3();
  const side = new Vector3();
  const normal = new Vector3();
  const twist = new Quaternion();
  points.forEach((point, index) => {
    const along = index / segments;
    curve.getTangentAt(along, tangent);
    side.set(0, 1, 0).cross(tangent).normalize();
    const roll = Math.sin(along * 17) * 0.9 + Math.sin(along * 6.3 + 1) * 1.3 + 1.2;
    side.applyQuaternion(twist.setFromAxisAngle(tangent, roll));
    normal.crossVectors(tangent, side);
    for (const edge of [-0.5, 0.5]) {
      positions.push(
        point.x + side.x * edge * STRIP_WIDTH,
        point.y + side.y * edge * STRIP_WIDTH,
        point.z + side.z * edge * STRIP_WIDTH,
      );
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(edge + 0.5, along * length);
    }
    if (index < segments) {
      const base = index * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);

  const frames = Math.max(1, library.prints.length);
  const material = createInkMaterial({
    light,
    side: DoubleSide,
    part: 0.43,
    uniforms: { uStrip: { value: library.strip }, uPull: { value: 0 } },
    head: /* glsl */ `
      uniform sampler2D uStrip;
      uniform float uPull;
    `,
    local: /* glsl */ `
      float loose = smoothstep(0.0, 6.0, uv.y);
      float wave = uv.y * 0.42 - uTime * 0.55;
      local += vec3(sin(wave), cos(wave * 0.8 + 1.0) * 1.3, sin(wave * 1.2 + 2.0)) * 0.3 * loose;
    `,
    surface: /* glsl */ `
      float cell = vUv.y / 0.62 + uPull;
      vec2 within = vec2(abs(vUv.x - 0.5), fract(cell));
      float hole = abs(fract(cell * 6.0) - 0.5);
      if (within.x > 0.405 && within.x < 0.462 && hole < 0.27) discard;
      vec2 inside = vec2((vUv.x - 0.5) / 0.74 + 0.5, (within.y - 0.05) / 0.9);
      albedo = vec3(0.16, 0.1, 0.24);
      if (all(greaterThan(inside, vec2(0.0))) && all(lessThan(inside, vec2(1.0)))) {
        float frame = mod(floor(cell), ${frames.toFixed(1)});
        albedo = textureGrad(
          uStrip, vec2(inside.x, (frame + inside.y) / ${frames.toFixed(1)}),
          dFdx(vUv) * vec2(1.35, ${(1.6 / frames).toFixed(4)}), dFdy(vUv) * vec2(1.35, ${(1.6 / frames).toFixed(4)})
        ).rgb;
        unlit = 0.72;
        glow = 0.1;
      }
    `,
  });
  const strip = new Mesh(geometry, material);
  strip.frustumCulled = false;
  return {
    strip,
    pull(amount: number) {
      if (material.uniforms.uPull) material.uniforms.uPull.value = amount;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
