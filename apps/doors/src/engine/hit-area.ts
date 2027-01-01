import { BoxGeometry, Mesh, MeshBasicMaterial, type Object3D } from "three";

const unseen = new MeshBasicMaterial();

/** Invisible box for the pointer, sized for fingers rather than for the drawing. */
export function createHitArea(
  parent: Object3D,
  size: readonly [number, number, number],
  at: readonly [number, number, number] = [0, 0, 0],
) {
  const area = new Mesh(new BoxGeometry(...size), unseen);
  area.position.set(...at);
  area.visible = false;
  parent.add(area);
  return area;
}
