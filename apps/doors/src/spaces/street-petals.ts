import { CircleGeometry, DoubleSide, InstancedMesh, Object3D, Vector3 } from "three";

import { createInkMaterial, type SpaceLight } from "../engine/ink-material";
import { damp, seeded, TAU } from "../engine/math";

const scratch = new Object3D();

/** Jacaranda petals that come down slowly, until something drives past. */
export function createPetals(light: SpaceLight, tree: Vector3, count: number) {
  const random = seeded(4);
  const material = createInkMaterial({
    light,
    color: "#b98aff",
    unlit: 0.75,
    part: 0,
    side: DoubleSide,
  });
  const mesh = new InstancedMesh(new CircleGeometry(0.055, 7).scale(1, 0.62, 1), material, count);
  mesh.frustumCulled = false;
  const petals = Array.from({ length: count }, () => ({
    at: new Vector3(tree.x + (random() - 0.5) * 7, random() * 5, tree.z + (random() - 0.3) * 4),
    seed: random() * TAU,
    fall: 0.35 + random() * 0.35,
  }));
  let wind = 0;
  return {
    mesh,
    gust() {
      wind = 3.4;
    },
    update(dt: number, time: number, still: boolean) {
      const step = still ? 0 : dt;
      wind = damp(wind, 0, 0.8, step);
      petals.forEach(({ at, fall, seed }, index) => {
        at.y -= fall * step;
        at.x += (Math.sin(time * 1.3 + seed) * 0.35 - wind * (0.6 + fall)) * step;
        at.z += Math.cos(time * 0.9 + seed) * 0.2 * step;
        if (at.y < 0.02) {
          const across = (Math.sin(seed * 91 + time) + 1) / 2;
          at.set(tree.x - 2.6 + across * 6.4, 4.2 + (seed % 1), tree.z + Math.cos(seed * 37) * 1.8);
        }
        scratch.position.copy(at);
        scratch.rotation.set(time * 1.1 + seed, seed * 3, time * 0.8 + seed * 2);
        scratch.updateMatrix();
        mesh.setMatrixAt(index, scratch.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      mesh.geometry.dispose();
      mesh.dispose();
      material.dispose();
    },
  };
}
