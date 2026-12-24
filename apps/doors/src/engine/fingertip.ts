import { Box3, type PerspectiveCamera, Sphere, type Vector2 } from "three";

import type { Hotspot } from "./types";

/** Pixels around the middle of a small thing that still mean that thing. */
const REACH = 18;
/** How many times smaller something is than the surface it lies on, to be meant instead of it. */
const LESSER = 3;

const box = new Box3();
const sphere = new Sphere();

/** Leaves the middle of a hotspot in `sphere.center`, in pixels, and answers its radius. */
function measure({ object }: Hotspot, camera: PerspectiveCamera, width: number, height: number) {
  box.setFromObject(object).getBoundingSphere(sphere);
  const { center } = sphere;
  const depth = -center.applyMatrix4(camera.matrixWorldInverse).z;
  if (depth <= 0) return Number.POSITIVE_INFINITY;
  const radius = ((sphere.radius * (camera.projectionMatrix.elements[5] ?? 1)) / depth) * height;
  center.applyMatrix4(camera.projectionMatrix);
  center.set((center.x * width) / 2, (center.y * height) / 2, 0);
  return radius / 2;
}

/**
 * What a tap was meant for. A letter in a door is too small to hit on a phone, and the door around
 * it is too large to miss.
 */
export function underFingertip(
  hotspots: Hotspot[],
  hit: Hotspot | null,
  tap: Vector2,
  camera: PerspectiveCamera,
  width: number,
  height: number,
): Hotspot | null {
  const largest = hit ? measure(hit, camera, width, height) / LESSER : Number.POSITIVE_INFINITY;
  let nearest = REACH;
  let meant = hit;
  for (const hotspot of hotspots) {
    if (hotspot.enabled && !hotspot.enabled()) continue;
    const radius = measure(hotspot, camera, width, height);
    const { x, y } = sphere.center;
    const away = Math.hypot(x - (tap.x * width) / 2, y - (tap.y * height) / 2);
    if (radius < largest && away < nearest) {
      nearest = away;
      meant = hotspot;
    }
  }
  return meant;
}
