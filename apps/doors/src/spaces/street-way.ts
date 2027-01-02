import { Vector3 } from "three";

import { lerp, smooth, span } from "../engine/math";
import type { Pose } from "../engine/rail";
import type { Frame } from "../engine/types";

export const FRONT = new Vector3(0, -0.02, -56);
const NEAR = 5.5; // m in front of the door, where the walk ends
const EYE = 1.48; // m

export const LENGTH = 4700; // px from the bus to the front door
export const PACE = 580; // px/s

// Shares of the way at which the view has opened up, the walk starts, and the view narrows again.
const OPENS = 0.19;
const SETS_OFF = 0.1;
const NARROWS = 0.6;
// Half the height of the picture at one metre, for wide and tall screens.
const STREET_LENS = [0.46, 0.74] as const;
const DOOR_LENS = [0.36, 0.64] as const;
const LOWERED = [0.05, 0.13] as const; // lens shift down, to show less of the road

const halfOf = (degrees: number) => Math.tan((degrees * Math.PI) / 360);

/** Eases in, but keeps some speed for the way through the door. */
const stride = (t: number) => (2.45 - 1.45 * t) * t * t;

/** Distance the bus has driven off, in metres. */
export const driven = (progress: number) => 200 * Math.max(0, progress - 0.004) ** 2;

export function walk(progress: number, from: Pose, { height, width }: Frame, out: Pose) {
  const tall = 1 - smooth(width / height, 0.7, 1.4);
  const opens = smooth(progress, 0, OPENS);
  const narrows = smooth(progress, NARROWS, 1);
  const way = span(progress, SETS_OFF, 1);
  const between = lerp(halfOf(from.fov), lerp(...STREET_LENS, tall), opens);
  out.position.set(
    lerp(from.position.x, FRONT.x, smooth(way, 0, 0.4)),
    lerp(from.position.y, FRONT.y + EYE, smooth(way)),
    lerp(from.position.z, FRONT.z + NEAR, stride(way)),
  );
  out.rotation.identity();
  out.fov = (Math.atan(lerp(between, lerp(...DOOR_LENS, tall), narrows)) * 360) / Math.PI;
  out.crop = 1;
  out.shift.copy(from.shift).multiplyScalar(1 - opens);
  out.shift.y -= lerp(...LOWERED, tall) * opens * (1 - narrows);
}

/** Share of the picture around the door without paint, and without ink. Ends well above 1. */
export const unpainted = (progress: number) =>
  1.35 * smooth(progress, 0.44, 0.75) + 9 * smooth(progress, 0.85, 0.95);
export const undrawn = (progress: number) =>
  1.35 * smooth(progress, 0.68, 0.92) + 9 * smooth(progress, 0.92, 0.97);

export const opened = (progress: number) => smooth(progress, 0.78, 0.96);
