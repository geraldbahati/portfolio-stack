import { Group, type Object3D, Vector3 } from "three";

import type { ModelSet } from "../engine/assets";
import { createHitArea } from "../engine/hit-area";
import { clamp, easeOutBack } from "../engine/math";
import type { Hotspot, SpaceContext } from "../engine/types";

const SIZE = 1.45;
// Speed in m/s, calm and fleeing.
const CRAWL = 0.3;
const SCURRY = 1.3;
// Flees if the pointer gets this close (m), then not again for a while (s).
const FLEE_DISTANCE = 0.5;
const FLEE_PAUSE = 2.2;
// Seconds it lies flat, and until it first appears.
const FLAT_FOR = 1.3;
const FIRST_DELAY = 1.6;
const LOST_DISTANCE = 1.8; // m out of view before it starts somewhere else

/** Surface to crawl on. Y is its normal, Z points towards the visitor. */
export interface Ground {
  plane: Object3D;
  spot: (out: Vector3) => void;
  hold: (out: Vector3) => void;
  edge: (near: Vector3, out: Vector3) => void;
}

const near = new Vector3();
const pointer = new Vector3();

/**
 * A bug that crawls around in view, runs from the pointer and hides in the dark. Once squashed it
 * stays away until the visitor comes in through the front door again.
 */
export function createBug(
  { part, root: model }: ModelSet,
  { burst, find, tweens, touch, reducedMotion }: SpaceContext,
  splat: (at: Vector3) => void,
) {
  const root = new Group();
  root.add(model);
  root.visible = false;
  const legs = [part("legs_a"), part("legs_b")] as const;
  const goal = new Vector3();
  let place: "hidden" | "out" | "leaving" | "flat" = "hidden";
  let ground: Ground | null = null;
  let hurry = false;
  /** Seconds until the next move, and until it can be scared again. */
  let rest = FIRST_DELAY;
  let brave = 0;
  let stride = 0;
  let squashed = 0;

  function appear(at: Vector3) {
    place = "out";
    hurry = true;
    rest = 0.4;
    root.position.copy(at);
    root.rotation.y = Math.atan2(goal.x - at.x, goal.z - at.z);
    root.visible = true;
    void tweens.run((t) => root.scale.setScalar(SIZE * t), {
      duration: 0.35,
      ease: (t) => easeOutBack(t, 2.5),
    });
  }

  function hide() {
    place = "hidden";
    rest = 0.3 + Math.random();
    root.visible = false;
  }

  async function squash() {
    const at = root.getWorldPosition(new Vector3());
    place = "flat";
    find("bug");
    burst(squashed === 0 ? "BUG!" : "REGRESSION!", at);
    splat(at);
    squashed += 1;
    await tweens.run(
      (t) => root.scale.set(SIZE * (1 + t * 0.35), SIZE * (1 - t * 0.9), SIZE * (1 + t * 0.35)),
      { duration: 0.12 },
    );
    await tweens.run(() => undefined, { duration: FLAT_FOR });
    if (place === "flat") root.visible = false;
  }

  /** Returns true once the goal has been reached. */
  function crawl(dt: number) {
    const [dx, dz] = [goal.x - root.position.x, goal.z - root.position.z];
    const left = Math.hypot(dx, dz);
    if (left < 0.05) return true;
    const turn = Math.atan2(dx, dz) - root.rotation.y;
    const off = Math.atan2(Math.sin(turn), Math.cos(turn));
    root.rotation.y += off * (1 - Math.exp(-9 * dt));
    const step = Math.min(left, (hurry ? SCURRY : CRAWL) * clamp(Math.cos(off), 0.15, 1) * dt);
    root.position.x += (dx / left) * step;
    root.position.z += (dz / left) * step;
    stride += step * 34;
    legs[0].rotation.y = Math.sin(stride) * 0.3;
    legs[1].rotation.y = -legs[0].rotation.y;
    legs[0].position.y = Math.max(0, Math.cos(stride)) * 0.008;
    legs[1].position.y = Math.max(0, -Math.cos(stride)) * 0.008;
    return false;
  }

  function flee(finger: Vector3, { hold }: Ground) {
    near.copy(root.position).sub(finger).setY(0);
    if (near.length() > FLEE_DISTANCE) return;
    brave = FLEE_PAUSE;
    hurry = true;
    hold(goal.copy(root.position).addScaledVector(near.normalize(), 0.9));
  }

  const hotspot: Hotspot = {
    object: createHitArea(root, [0.36, 0.26, 0.4], [0, 0.08, 0]),
    cursor: "press",
    label: "Squash the bug",
    enabled: () => place === "out" || place === "leaving",
    onClick: () => void squash(),
  };

  return {
    hotspot,
    /** `where` is the surface in view, or null to make it hide. `finger` is the pointer. */
    update(dt: number, where: Ground | null, finger: Vector3) {
      if (where && place === "hidden") ground = where;
      if (!ground || place === "flat") return;
      const { edge, hold, plane, spot } = ground;
      const over = where !== ground;
      if (place === "hidden") {
        rest -= dt;
        if (over || rest > 0) return;
        plane.add(root);
        spot(goal);
        edge(goal, near);
        appear(reducedMotion ? goal : near);
        return;
      }
      hold(near.copy(root.position));
      if (near.distanceTo(root.position) > LOST_DISTANCE) return hide();
      if (over && place === "out") {
        place = "leaving";
        hurry = true;
        edge(root.position, goal);
      }
      brave -= dt;
      if (!touch && !over && brave < 0) flee(plane.worldToLocal(pointer.copy(finger)), ground);
      if (!reducedMotion && !crawl(dt)) return;
      if (over) return hide();
      hurry = false;
      rest -= dt;
      if (reducedMotion || rest > 0) return;
      rest = 0.3 + Math.random() * 1.6;
      spot(goal);
    },
    reset() {
      place = "hidden";
      rest = FIRST_DELAY;
      root.visible = false;
    },
  };
}
