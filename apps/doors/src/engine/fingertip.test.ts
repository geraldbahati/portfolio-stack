import { BoxGeometry, Mesh, PerspectiveCamera, Vector2 } from "three";
import { describe, expect, it } from "vitest";

import { underFingertip } from "./fingertip";
import type { Hotspot } from "./types";

const WIDTH = 390;
const HEIGHT = 844;

const camera = new PerspectiveCamera(48, WIDTH / HEIGHT, 0.05, 100);
camera.position.set(0, 0, 8);
camera.updateMatrixWorld();

function spot(label: string, size: [number, number], at: [number, number]): Hotspot {
  const object = new Mesh(new BoxGeometry(...size, 0.05));
  object.position.set(...at, 0);
  return { label, object, cursor: "press", onClick: () => undefined };
}

const letter = spot("letter", [0.25, 0.1], [0, -0.4]);
const bell = spot("bell", [0.04, 0.04], [1, 0]);
const door = spot("door", [1.3, 2.5], [0, 0]);
const pixelsPerMetre = HEIGHT / (2 * 8 * Math.tan((24 * Math.PI) / 180));

/** Taps a number of pixels beside a point on the drawing. */
function tap(hit: Hotspot | null, at: [number, number], beside: [number, number]) {
  const x = at[0] * pixelsPerMetre + beside[0];
  const y = at[1] * pixelsPerMetre + beside[1];
  const pointer = new Vector2(x / (WIDTH / 2), y / (HEIGHT / 2));
  return underFingertip([letter, bell, door], hit, pointer, camera, WIDTH, HEIGHT)?.label;
}

describe("fingertip", () => {
  it("finds a small thing next to the finger", () => {
    expect(tap(null, [1, 0], [11, -11])).toBe("bell");
    expect(tap(null, [1, 0], [30, 0])).toBeUndefined();
  });

  it("prefers a small thing over the surface it lies on, and only close by", () => {
    expect(tap(door, [0, -0.4], [4, 14])).toBe("letter");
    expect(tap(door, [0, 0], [0, 0])).toBe("door");
  });

  it("keeps what was hit when nothing much smaller is near", () => {
    expect(tap(letter, [0, -0.4], [10, 0])).toBe("letter");
  });
});
