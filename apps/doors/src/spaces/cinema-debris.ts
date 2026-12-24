import {
  type BufferGeometry,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  type Mesh,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import type { ModelSet } from "../engine/assets";
import { createInkMaterial, createOverlayMaterial, type SpaceLight } from "../engine/ink-material";
import { seeded, TAU } from "../engine/math";

const matrix = new Matrix4();
const spin = new Quaternion();
const size = new Vector3();

const FIELD = { near: 46, far: -150 };
const FIELD_LENGTH = FIELD.near - FIELD.far;
const ROCK_KINDS = 4;

/** Boulders that pass the wreck. `drift` metres of travel carry them towards the viewer. */
export function createRocks(set: ModelSet, count: number) {
  const random = seeded(41);
  const models = Array.from({ length: ROCK_KINDS }, (_, kind) => set.part(`rock${kind}`) as Mesh);
  const rocks = Array.from({ length: count }, (_, index) => {
    // One in three shoots past close by, on the sides where no visitor ever flies.
    const close = index % 3 === 0;
    const angle = close ? Math.PI * (0.86 + random() * 1.24) : random() * TAU;
    const reach = close ? 13 + random() * 7 : 20 + random() * 48;
    const scale = close
      ? 0.5 + random() * 1.5
      : (0.8 + random() ** 3 * 7.5) * (reach > 32 ? 1.35 : 0.75);
    return {
      kind: index % ROCK_KINDS,
      x: Math.cos(angle) * (reach + scale),
      y: Math.sin(angle) * (reach * 0.72 + scale) + 2,
      z: FIELD.far + random() * FIELD_LENGTH,
      scale: new Vector3(scale, scale * (0.85 + random() * 0.6), scale * (0.8 + random() * 0.4)),
      axis: new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(),
      turn: random() * TAU,
      speed: (random() - 0.5) * 0.22,
    };
  });
  const meshes = models.map((model, kind) => {
    model.visible = false;
    const amount = rocks.filter((rock) => rock.kind === kind).length;
    const mesh = new InstancedMesh(model.geometry, set.material, amount);
    mesh.frustumCulled = false;
    return mesh;
  });
  const position = new Vector3();

  return {
    meshes,
    update(time: number, drift: number) {
      const used = new Array<number>(ROCK_KINDS).fill(0);
      for (const { kind, x, y, z: start, scale, axis, turn, speed } of rocks) {
        const travelled =
          (((start - FIELD.far + drift) % FIELD_LENGTH) + FIELD_LENGTH) % FIELD_LENGTH;
        const edge = Math.min(1, travelled / 24, (FIELD_LENGTH - travelled) / 10);
        matrix.compose(
          position.set(x, y, FIELD.far + travelled),
          spin.setFromAxisAngle(axis, turn + time * speed),
          size.copy(scale).multiplyScalar(Math.max(0.001, edge)),
        );
        const index = used[kind] ?? 0;
        meshes[kind]?.setMatrixAt(index, matrix);
        used[kind] = index + 1;
      }
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const mesh of meshes) mesh.dispose();
    },
  };
}

/** Torn corners of the wreck that drag a line of light behind them. */
const TRAILS = [
  [-5.6, 7.25, -7.7],
  [3.7, 7.25, -7.7],
  [6.02, 8.9, -4.4],
  [6.02, 8.5, -5.6],
  [6.02, 6.6, -0.2],
  [-10.2, -0.1, -1],
  [-8.3, -0.1, -3.7],
  [-7.2, -0.1, 2.1],
] as const;

/** White streaks along the direction of flight. They are few at rest and many at speed. */
export function createStreaks(light: SpaceLight, count: number) {
  const material = createOverlayMaterial({
    light,
    uniforms: {
      uRush: { value: 0 },
      uDrift: { value: 0 },
      uTrails: { value: TRAILS.map((corner) => new Vector3(...corner)) },
    },
    head: `
      #define TRAILS ${TRAILS.length}
      uniform float uRush, uDrift;
      uniform vec3 uTrails[TRAILS];
    `,
    vertex: /* glsl */ `
      vec3 seed = vec3(
        hash(vec2(vInstance, 1.3)), hash(vec2(vInstance, 7.1)), hash(vec2(vInstance, 3.7)));
      float angle = seed.x * 6.28318;
      float reach = mix(10.0, 40.0, seed.y * seed.y);
      float span = mix(5.0, 26.0, seed.z) * (0.35 + uRush * 1.5);
      float shown = step(hash(vec2(vInstance, 9.9)), 0.16 + uRush);
      float travel = fract(seed.z * 7.7 + uDrift * mix(0.006, 0.016, seed.x)) * 190.0 - 120.0;
      vec3 centre = vec3(cos(angle) * reach, sin(angle) * reach * 0.8 + 3.0, travel);
      int trail = int(vInstance) / 3;
      if (trail < TRAILS) {
        float dash = fract(seed.x + uDrift * mix(0.03, 0.07, seed.y));
        span = mix(3.0, 9.0, seed.z) * (0.8 + uRush);
        centre = uTrails[trail] + vec3(seed.x * 0.16, seed.y * 0.16, 2.0 + dash * 34.0);
        shown = sin(dash * 3.14159) * (0.7 + uRush);
      }
      vec3 beside = normalize(cross(vec3(0.0, 0.0, 1.0), cameraPosition - centre));
      float away = distance(cameraPosition, centre);
      world = centre + vec3(0.0, 0.0, position.y * span)
        + beside * position.x * (0.02 + away * 0.0014) * shown;
    `,
    fragment: /* glsl */ `
      color = vec3(1.0, 0.99, 0.94);
      alpha = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.7, vUv.y) * 0.85;
      glow = 0.3;
    `,
  });
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1), material, count);
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, matrix.identity());
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  const { uRush, uDrift } = material.uniforms;
  return {
    mesh,
    update(rush: number, drift: number) {
      if (uRush) uRush.value = rush;
      if (uDrift) uDrift.value = drift;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

function kernelGeometry(): BufferGeometry {
  const random = seeded(9);
  const puffs = Array.from({ length: 5 }, (_, index) => {
    const puff = new IcosahedronGeometry(0.03 + random() * 0.014, 1);
    const angle = (index / 5) * TAU;
    puff.translate(
      Math.cos(angle) * 0.03,
      (random() - 0.5) * 0.04,
      Math.sin(angle) * 0.03 + (random() - 0.5) * 0.01,
    );
    return puff;
  });
  return mergeGeometries(puffs);
}

/** Popcorn without gravity. It hangs around its bucket until somebody startles it. */
export function createPopcorn(light: SpaceLight, home: Vector3, count: number) {
  const random = seeded(23);
  const material = createInkMaterial({
    light,
    color: "#fff2c2",
    unlit: 0.45,
    surface: "part *= step(vDistance, 2.6);",
  });
  const mesh = new InstancedMesh(kernelGeometry(), material, count);
  mesh.frustumCulled = false;
  const pieces = Array.from({ length: count }, () => {
    const away = 0.25 + random() ** 1.6 * 2.6;
    const angle = random() * TAU;
    const rest = new Vector3(
      home.x + Math.cos(angle) * away,
      home.y + 0.25 + random() * away * 0.9,
      home.z + Math.sin(angle) * away * 0.8 - 0.2,
    );
    return {
      rest,
      at: rest.clone(),
      speed: new Vector3(),
      axis: new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(),
      turn: random() * TAU,
      phase: random() * TAU,
      scale: 0.45 + random() * 0.4,
    };
  });
  const goal = new Vector3();

  return {
    mesh,
    /** Throws every piece away from a point. */
    burst(from: Vector3, strength: number) {
      for (const piece of pieces) {
        piece.at.lerp(from, 0.75);
        piece.speed
          .set(random() - 0.5, random() * 0.9 + 0.1, random() - 0.6)
          .normalize()
          .multiplyScalar(strength * (0.5 + random()));
      }
    },
    update(dt: number, time: number, push: number) {
      pieces.forEach((piece, index) => {
        goal.set(
          piece.rest.x + Math.sin(time * 0.31 + piece.phase) * 0.18,
          piece.rest.y + Math.sin(time * 0.43 + piece.phase * 2) * 0.16,
          piece.rest.z + Math.cos(time * 0.27 + piece.phase) * 0.18,
        );
        piece.speed.addScaledVector(goal.sub(piece.at), dt * 0.9);
        piece.speed.z += push * dt * 2.4;
        piece.speed.multiplyScalar(Math.exp(-dt * 1.1));
        piece.at.addScaledVector(piece.speed, dt);
        piece.turn += dt * (0.4 + piece.speed.length() * 3);
        matrix.compose(
          piece.at,
          spin.setFromAxisAngle(piece.axis, piece.turn),
          size.setScalar(piece.scale),
        );
        mesh.setMatrixAt(index, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

/** Specks that catch the projector's light on their way through the beam. */
export function createDust(light: SpaceLight, lens: Vector3, target: Vector3, count: number) {
  const random = seeded(77);
  const material = createOverlayMaterial({
    light,
    additive: true,
    uniforms: { uFlight: { value: target.clone().sub(lens) }, uLens: { value: lens } },
    head: "uniform vec3 uFlight, uLens;",
    vertex: /* glsl */ `
      vec3 seed = vec3(
        hash(vec2(vInstance, 2.3)), hash(vec2(vInstance, 5.1)), hash(vec2(vInstance, 8.7)));
      float along = fract(seed.x + uTime * 0.008 * (0.5 + seed.y));
      vec2 spread = (vec2(seed.y, seed.z) - 0.5) * vec2(8.0, 4.4) * along;
      vec3 centre = uLens + uFlight * along + vec3(spread, 0.0);
      centre += vec3(sin(uTime * 0.4 + seed.x * 40.0), cos(uTime * 0.33 + seed.y * 40.0), 0.0) * 0.14;
      vec3 away = normalize(cameraPosition - centre);
      vec3 beside = normalize(cross(vec3(0.0, 1.0, 0.0), away));
      world = centre + (beside * position.x + cross(away, beside) * position.y)
        * mix(0.018, 0.05, seed.z);
    `,
    fragment: /* glsl */ `
      float twinkle = 0.5 + 0.5 * sin(uTime * 2.0 + vInstance * 1.7);
      color = vec3(1.0, 0.96, 0.84);
      alpha = smoothstep(0.5, 0.2, distance(vUv, vec2(0.5))) * twinkle * 0.8;
      glow = 0.5;
    `,
  });
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1), material, count);
  for (let i = 0; i < count; i++) {
    matrix.makeTranslation(random(), 0, 0);
    mesh.setMatrixAt(i, matrix);
  }
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return {
    mesh,
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
