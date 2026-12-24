import { Vector3 } from "three";

import type { Pose } from "../engine/rail";
import type { Frame } from "../engine/types";
import type { Stand } from "./street-nganya";

/** Where the visitor stands. */
const EYE = new Vector3(0, 1.4, -3);
/** The bus shows its side on a wide screen, and its face on a tall one. */
const ACROSS: Stand = { x: -1.5, z: -14, yaw: -0.89 };
const FACING: Stand = { x: 0.1, z: -14, yaw: -0.13 };

/** What the interface needs at the edges, in pixels, and the width that a link should have. */
const ABOVE = 20;
const BELOW = 92;
const ASIDE = 18;
/** The same for a link, which must not lie under anything, and the width that it should have. */
const CLEAR = { above: 72, below: 78 };
const LINK = 92;

type Corner = readonly [across: number, up: number, ahead: number];

/** The outermost corners of the bus, of its face alone, and of what has to be read on it. */
const WHOLE: readonly Corner[] = [
  [-1.56, 2.9, 0.12],
  [1.56, 1.6, 0.12],
  [-1.3, 0, 0.37],
  [1.3, 0, 0.37],
  [0, 3.98, -0.4],
  [1.1, 3.98, -0.4],
  [1.3, 0, -8.4],
  [1.225, 3.7, -8.5],
];
const FACE: readonly Corner[] = [
  [-1.17, 0, 0.37],
  [1.17, 0, 0.37],
  [-1.17, 3.98, -0.4],
  [1.17, 3.98, -0.4],
];
const PANES: readonly Corner[] = [
  [1.23, 0.64, -3.04],
  [1.23, 2.9, -3.04],
  [1.23, 0.64, -8.08],
  [1.23, 2.9, -8.08],
];
/** The furthest pane, which is the smallest. */
const LAST: readonly Corner[] = [
  [1.23, 1.75, -6.85],
  [1.23, 2.9, -8.08],
];

/** The space that corners take up in the picture, in metres on a wall one metre away. */
function extentOf(corners: readonly Corner[], { x, yaw, z }: Stand) {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const seen = corners.map(([across, up, ahead]) => {
    const far = EYE.z - (z - sin * across + cos * ahead);
    return [(x + cos * across + sin * ahead - EYE.x) / far, (up - 0.14 - EYE.y) / far] as const;
  });
  const [acrosses, ups] = [seen.map(([across]) => across), seen.map(([, up]) => up)];
  const [left, right] = [Math.min(...acrosses), Math.max(...acrosses)];
  const [bottom, top] = [Math.min(...ups), Math.max(...ups)];
  return { left, right, bottom, top, width: right - left, height: top - bottom };
}

/** Moves a stretch as little as possible to get it between two limits. */
const between = (start: number, end: number, least: number, most: number) =>
  Math.max(0, least - start) || Math.min(0, most - end);

/** A tall screen has no room for its side. */
export const isTall = ({ height, width }: Frame) => height > width;
export const standFor = (frame: Frame) => (isTall(frame) ? FACING : ACROSS);

/** Fills the screen with the bus, and gets closer where its links would be too small. */
export function frameBus(out: Pose, frame: Frame) {
  const { height, width } = frame;
  const side = !isTall(frame);
  const stand = standFor(frame);
  const [roomWidth, roomHeight] = [width - ASIDE * 2, height - ABOVE - BELOW];
  const bus = extentOf(side ? WHOLE : FACE, stand);
  let metre = Math.min((side ? roomWidth : width) / bus.width, roomHeight / bus.height);
  let x = width / 2 - (metre * (bus.left + bus.right)) / 2;
  let y = ABOVE + roomHeight / 2 + (metre * (bus.top + bus.bottom)) / 2;
  if (side) {
    const panes = extentOf(PANES, stand);
    const wanted = LINK / extentOf(LAST, stand).width;
    const free = height - CLEAR.above - CLEAR.below;
    const most = Math.min(roomWidth / panes.width, free / panes.height);
    metre = Math.max(metre, Math.min(wanted, most));
    x = width / 2 - (metre * (bus.left + bus.right)) / 2;
    y = ABOVE + roomHeight / 2 + (metre * (bus.top + bus.bottom)) / 2;
    x += between(x + panes.left * metre, x + panes.right * metre, ASIDE, width - ASIDE);
    const [top, bottom] = [y - panes.top * metre, y - panes.bottom * metre];
    y += between(top, bottom, CLEAR.above, height - CLEAR.below);
  }
  out.position.copy(EYE);
  out.rotation.identity();
  out.fov = (Math.atan(height / 2 / metre) * 360) / Math.PI;
  out.crop = 1;
  out.shift.set(x / width - 0.5, 0.5 - y / height);
}
