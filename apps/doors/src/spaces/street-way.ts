import { Vector3 } from "three";

import { lerp, smooth, span } from "../engine/math";
import type { Pose } from "../engine/rail";
import type { Frame } from "../engine/types";

/** Where the front door stands: far down the street, on the road. */
export const FRONT = new Vector3(0, -0.02, -56);
/** Metres from there to the end of the walk, where it goes on through the door, and up to the eyes. */
const NEAR = 5.5;
const EYE = 1.48;

/** Pixels of scrolling from the bus to the front door, and how many of them a second takes. */
export const LENGTH = 4700;
export const PACE = 580;

/** The share of the way in which the picture opens up behind the bus, and at which they set off. */
const OPENS = 0.19;
const SETS_OFF = 0.1;
/** From here on the door fills more and more of it. */
const NARROWS = 0.6;
/** How wide the lens is, on a wide screen and on a tall one: half of the picture a metre away. */
const BETWEEN = [0.46, 0.74] as const;
const BEFORE = [0.36, 0.64] as const;
/** Shares of the picture by which it slides down. There is more to see above the road. */
const LOWERED = [0.05, 0.13] as const;

const halfOf = (degrees: number) => Math.tan((degrees * Math.PI) / 360);

/** Gathers pace, and keeps some of it for the way through the door. */
const stride = (t: number) => (2.45 - 1.45 * t) * t * t;

/** How far the bus has driven off, in metres. It pulls away slowly, and then faster and faster. */
export const driven = (progress: number) => 200 * Math.max(0, progress - 0.004) ** 2;

/** Down the middle of the street, from wherever the visitor has watched the bus. */
export function walk(progress: number, from: Pose, { height, width }: Frame, out: Pose) {
  const tall = 1 - smooth(width / height, 0.7, 1.4);
  const opens = smooth(progress, 0, OPENS);
  const narrows = smooth(progress, NARROWS, 1);
  const way = span(progress, SETS_OFF, 1);
  const between = lerp(halfOf(from.fov), lerp(...BETWEEN, tall), opens);
  out.position.set(
    lerp(from.position.x, FRONT.x, smooth(way, 0, 0.4)),
    lerp(from.position.y, FRONT.y + EYE, smooth(way)),
    lerp(from.position.z, FRONT.z + NEAR, stride(way)),
  );
  out.rotation.identity();
  out.fov = (Math.atan(lerp(between, lerp(...BEFORE, tall), narrows)) * 360) / Math.PI;
  out.crop = 1;
  out.shift.copy(from.shift).multiplyScalar(1 - opens);
  out.shift.y -= lerp(...LOWERED, tall) * opens * (1 - narrows);
}

/**
 * How far the paint has run out by then, and the ink after it: 0 is nowhere, 1 is the whole picture.
 * In the end there is nothing left of either, whichever way anybody looks.
 */
export const unpainted = (progress: number) =>
  1.35 * smooth(progress, 0.44, 0.75) + 9 * smooth(progress, 0.85, 0.95);
export const undrawn = (progress: number) =>
  1.35 * smooth(progress, 0.68, 0.92) + 9 * smooth(progress, 0.92, 0.97);

/** How far the front door is open by then. */
export const opened = (progress: number) => smooth(progress, 0.78, 0.96);
