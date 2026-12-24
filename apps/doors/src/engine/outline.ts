import { type Box3, Mesh, type Object3D, type PerspectiveCamera, Vector3 } from "three";

interface Outline {
  left: number;
  top: number;
  width: number;
  height: number;
}

const corner = new Vector3();

/** The rectangle that something takes up in a view of this size. None if it reaches behind the camera. */
export function outlineOf(
  object: Object3D,
  camera: PerspectiveCamera,
  width: number,
  height: number,
): Outline | null {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  let behind = false;
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
    const { min, max } = child.geometry.boundingBox as Box3;
    for (let index = 0; index < 8; index++) {
      corner.set(index & 1 ? max.x : min.x, index & 2 ? max.y : min.y, index & 4 ? max.z : min.z);
      corner.applyMatrix4(child.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      behind ||= corner.z >= 0;
      corner.applyMatrix4(camera.projectionMatrix);
      const x = ((corner.x + 1) / 2) * width;
      const y = ((1 - corner.y) / 2) * height;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  });
  return behind ? null : { left, top, width: right - left, height: bottom - top };
}
