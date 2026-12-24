import { Color, IcosahedronGeometry, InstancedMesh, Object3D, type Vector3 } from "three";

import { createInkMaterial, type SpaceLight } from "../engine/ink-material";
import { easeOutBack, smooth, span } from "../engine/math";

const scratch = new Object3D();
const colour = new Color();

/** Puffs of smoke, round as in a comic. The oldest one makes room for the next. */
export function createSmoke(light: SpaceLight, count: number) {
  const material = createInkMaterial({
    light,
    unlit: 1,
    part: 0.2,
    // Eight small balls that have grown into one.
    local: /* glsl */ `
      vec3 way = normalize(position);
      float reach = 0.0;
      for (int i = 0; i < 8; i++) {
        vec3 ball = vec3(i & 1, (i >> 1) & 1, i >> 2) * 0.58 - 0.29;
        float along = dot(way, ball);
        float far = along + sqrt(max(0.0, 0.085 + along * along));
        if (far <= reach) continue;
        reach = far;
        normalLocal = normalize(way * far - ball);
      }
      local = way * reach;
    `,
    surface: /* glsl */ `
      float lit = dot(normalWorld, normalize(vec3(-0.4, 0.85, 0.35))) + speck * 1.4;
      albedo *= mix(vec3(0.72, 0.5, 0.78), vec3(1.0), smoothstep(-0.12, 0.02, lit));
      albedo = mix(albedo, vec3(1.0, 0.97, 0.92), smoothstep(0.62, 0.7, lit) * 0.7);
    `,
  });
  const mesh = new InstancedMesh(new IcosahedronGeometry(1, 3), material, count);
  mesh.frustumCulled = false;
  const puffs = Array.from({ length: count }, (_, index) => {
    mesh.setColorAt(index, colour.set("#ffffff"));
    return { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, size: 0, age: 1, life: 1 };
  });
  let next = 0;
  return {
    mesh,
    /** Lets one go at a place, with a push in metres per second. */
    puff(at: Vector3, size: number, color: string, push?: { x: number; z: number }) {
      const index = next % count;
      const vary = (most: number) => (Math.random() - 0.5) * most;
      Object.assign(puffs[index] as (typeof puffs)[number], {
        x: at.x + vary(0.6),
        y: at.y + vary(0.2),
        z: at.z + vary(0.6),
        dx: (push?.x ?? 0) + vary(3),
        dy: 0.5 + Math.random() * 1.9,
        dz: (push?.z ?? 0) + vary(3),
        size: size * (0.45 + Math.random() ** 2 * 1.1),
        age: 0,
        life: 0.8 + Math.random() * 0.8,
      });
      mesh.setColorAt(index, colour.set(color));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      next += 1;
    },
    update(dt: number) {
      puffs.forEach((puff, index) => {
        puff.age += dt;
        const share = puff.age / puff.life;
        const slows = Math.exp(-puff.age * 2.2);
        puff.x += puff.dx * slows * dt;
        puff.y += puff.dy * slows * dt;
        puff.z += puff.dz * slows * dt;
        const size = puff.size * easeOutBack(span(share, 0, 0.22)) * (1 - smooth(share, 0.4, 1));
        scratch.position.set(puff.x, puff.y, puff.z);
        scratch.rotation.set(index * 1.9, index * 0.7 + puff.age * puff.dx * 0.3, 0);
        scratch.scale.setScalar(share < 1 ? size : 0);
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
