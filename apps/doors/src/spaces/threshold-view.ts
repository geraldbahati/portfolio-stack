import type { RailKey } from "../engine/rail";

/** Shared with the page, which draws the same door in SVG while this one loads. */
export const OPENING_SHOT = { height: 1.45, distance: 10.5, fov: 25.5, crop: 0.6 } as const;

const { height, distance, fov, crop } = OPENING_SHOT;

export const THRESHOLD_RAIL: readonly RailKey[] = [
  { at: 0, eye: [0, height, distance], look: [0, height, 0], fov, crop },
  { at: 0.5, eye: [0, 1.46, 5.6], look: [0, 1.42, 0], fov: 38, crop: 0.5 },
  { at: 1, eye: [0, 1.5, 2.1], look: [0, 1.5, 0], fov: 56 },
];
