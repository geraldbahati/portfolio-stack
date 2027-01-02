import type { Object3D } from "three";
import { Vector3, type Vector4 } from "three";

import type { ModelSet } from "../engine/assets";
import { createHitArea } from "../engine/hit-area";
import { damp, smooth } from "../engine/math";
import type { Frame, Hotspot, SpaceContext } from "../engine/types";

// Sea level and diving depth in metres.
const SEA = -3;
const DEPTH = 5.4;
// Seconds per round, before it first surfaces, and above the water.
const ROUND = 17;
const FIRST = 3;
const STAYS = 8.5;

const point = new Vector3();

/**
 * A whale with containers on its back, like the Docker logo. It surfaces now and then. `ring` tells
 * the sea where: x, z, and how far it is out of the water.
 */
export function createWhale(
  set: ModelSet,
  { burst, find, reducedMotion }: SpaceContext,
  ring: Vector4,
) {
  const [body, tail, spout] = ["whale", "whale_tail", "whale_spout"].map(set.part) as [
    Object3D,
    Object3D,
    Object3D,
  ];
  body.attach(tail);
  body.attach(spout);
  body.rotation.y = 0.32;
  spout.scale.setScalar(0.001);
  let clock = 0;
  let blows = 0;

  const hotspot: Hotspot = {
    object: createHitArea(body, [9.6, 5.4, 4.4], [0, 1.9, 0]),
    cursor: "press",
    label: "Wave at the whale",
    enabled: () => ring.z > 0.6,
    onClick() {
      blows = 1.6;
      find("whale");
      burst("SHIPPED!", body.localToWorld(point.set(-1, 4.6, 0)));
    },
  };

  return {
    hotspot,
    update({ dt, time }: Frame, x: number, z: number) {
      clock += dt;
      const at = (clock + ROUND - FIRST) % ROUND;
      const up = reducedMotion
        ? 1
        : smooth(at, 0, 1.7) * (1 - smooth(at, STAYS, STAYS + 2)) * (clock > FIRST ? 1 : 0);
      const swell = reducedMotion ? 0 : Math.sin(time * 1.2) * 0.12;
      body.position.set(x, SEA + swell - DEPTH * (1 - up), z);
      body.rotation.z = (1 - up) * (at < STAYS ? -0.35 : 0.4) + swell * 0.12;
      body.visible = up > 0.01;
      tail.rotation.z = Math.sin(time * 1.7) * 0.2 * up;
      blows = Math.max(0, blows - dt);
      const breath = blows > 0 ? 1.35 : smooth(at, 1.5, 2) * (1 - smooth(at, 3.4, 4.2));
      const size = damp(spout.scale.y, up > 0.5 ? breath : 0, 9, dt);
      const flutter = 1 + Math.sin(time * 21) * 0.05;
      spout.scale.set(
        Math.max(0.001, size * flutter),
        Math.max(0.001, size / flutter),
        size + 0.001,
      );
      ring.set(x, z, up, 0);
    },
  };
}
