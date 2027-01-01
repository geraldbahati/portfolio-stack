import { Object3D, Vector3 } from "three";

import { clamp, lerp } from "../engine/math";
import { openingFor, type Pose } from "../engine/rail";
import type { Ground } from "./hallway-bug";

const LOW = 0.64; // lowest usable point, from the middle (0) to the edge (1); the map is below it
// Metres of floor to use from there on, and half the width between the door steps.
const STRETCH = 2.4;
const AISLE = 0.75;

const between = (low: number, high: number) => lerp(low, high, Math.random());

/**
 * Where the bug can crawl: the floor between the door steps, and the end wall with the pictures.
 * `corner` is the far right corner of the hallway at the ceiling.
 */
export function createGrounds(corner: Vector3, doors: readonly { at: Vector3 }[]) {
  const eye = new Vector3();
  const ahead = new Vector3();
  const aside = new Vector3();
  let wide = 1;
  let nearest = 1;

  const floor: Ground = {
    plane: new Object3D(),
    spot(out) {
      const away = nearest + Math.random() * STRETCH;
      out.copy(eye).addScaledVector(ahead, away);
      out.addScaledVector(aside, between(-0.7, 0.7) * wide * away);
      floor.hold(out);
    },
    hold(out) {
      const x = clamp(out.x, -AISLE, AISLE);
      const along = (away: number) => eye.z + (away - (x - eye.x) * ahead.x) / ahead.z;
      const z = clamp(out.z, along(nearest + STRETCH), along(nearest));
      out.set(x, 0, clamp(z, corner.z + 1.7, -2));
    },
    edge(near, out) {
      const away = ({ at }: { at: Vector3 }) => Math.abs(near.z - at.z);
      const beside = doors.reduce((best, door) => (away(door) < away(best) ? door : best));
      out.set(-Math.sign(beside.at.x) * (corner.x - 0.02), 0, near.z);
    },
  };

  const wall: Ground = {
    plane: new Object3D(),
    spot(out) {
      out.set(between(0.98, 1.73) * (Math.random() < 0.5 ? -1 : 1), 0, between(-3, -1.25));
    },
    hold(out) {
      const x = Math.sign(out.x) * clamp(Math.abs(out.x), 0.98, 1.73);
      out.set(x, 0, clamp(out.z, -3, -1.25));
    },
    edge: (near, out) => out.set(Math.sign(near.x) * 0.84, 0, near.z),
  };
  wall.plane.position.z = corner.z + 0.05;
  wall.plane.rotation.x = Math.PI / 2;

  return {
    floor,
    wall,
    see(pose: Pose, aspect: number) {
      const high = Math.tan((openingFor(pose, aspect) * Math.PI) / 360);
      wide = high * aspect;
      eye.copy(pose.position);
      nearest = eye.y / (high * LOW);
      ahead.set(0, 0, -1).applyQuaternion(pose.rotation);
      aside.set(-ahead.z, 0, ahead.x);
    },
  };
}
