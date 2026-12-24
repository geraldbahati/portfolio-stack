import { Box3, BufferAttribute, BufferGeometry, Group, Mesh, Object3D, Sphere } from "three";

/** Numbers that a corner has: its place, its normal, its colour and line, its place on the atlas. */
const SIZE = 12;
/** Places are on a grid with so many steps to a metre, as in blender/kit.py. */
const GRID = 4096;

interface Header {
  nodes: {
    name: string;
    mesh?: number;
    at: [number, number, number];
    turn: [number, number, number, number];
    size: [number, number, number];
  }[];
  /** How many corners and triangles each mesh has. */
  meshes: [corners: number, triangles: number][];
  /** Whether light has been baked for it. */
  atlas: boolean;
}

const total = (meshes: Header["meshes"], which: 0 | 1) =>
  meshes.reduce((sum, mesh) => sum + mesh[which], 0);

/** Brings back the sign that `zigzag` in blender/pack.py has folded away. */
const unfold = (value: number) => (value >>> 1) ^ -(value & 1);

/** Unpacks what blender/pack.py has packed, down to the last bit. */
export function unpackModel(buffer: ArrayBuffer): Group {
  const start = 4 + new DataView(buffer).getUint32(0, true);
  const text = new TextDecoder().decode(new Uint8Array(buffer, 4, start - 4));
  const { atlas, meshes, nodes } = JSON.parse(text) as Header;
  const bytes = new Uint8Array(buffer, start);
  const [corners, triangles] = [total(meshes, 0), total(meshes, 1)];
  const byte = (at: number) => bytes[at] as number;
  const names = corners * (atlas ? 20 : 16);
  let corner = 0;
  let triangle = 0;

  /** Adds what nobody could expect of the next corner to a guess: rows `a` plus `b` minus `c`. */
  function surprise(rows: Int32Array, row: number, a: number, b: number, c: number) {
    const [to, first, second, third] = [row * SIZE, a * SIZE, b * SIZE, c * SIZE];
    const guess = (k: number) =>
      (rows[first + k] as number) + (rows[second + k] as number) - (rows[third + k] as number);
    for (let k = 0; k < 3; k++) {
      const at = corner + k * corners;
      const folded = byte(at) | (byte(at + 3 * corners) << 8) | (byte(at + 6 * corners) << 16);
      rows[to + k] = guess(k) + unfold(folded);
    }
    for (let k = 3; k < 10; k++) rows[to + k] = (guess(k) + byte(corner + (k + 6) * corners)) & 255;
    for (let k = 10; atlas && k < SIZE; k++) {
      const at = corner + (k + 6) * corners;
      rows[to + k] = (guess(k) + unfold(byte(at) | (byte(at + 2 * corners) << 8))) & 65535;
    }
    corner += 1;
  }

  const geometries = meshes.map(([count, faces]) => {
    // The first row stays empty. It is what comes before the first corner.
    const rows = new Int32Array((count + 1) * SIZE);
    const index = count > 65535 ? new Uint32Array(faces * 3) : new Uint16Array(faces * 3);
    const now = [0, 0, 0];
    let before = [0, 0, 0];
    let known = 0;
    for (let face = 0; face < faces; face++, triangle++) {
      for (let side = 0; side < 3; side++) {
        const at = names + triangle + side * triangles;
        const name = byte(at) | (byte(at + 3 * triangles) << 8) | (byte(at + 6 * triangles) << 16);
        if (name > 0) {
          now[side] = known + 1 - name;
        } else {
          const [one, two] = now as [number, number];
          const others = side === 2 ? before.filter((row) => row !== one && row !== two) : [];
          known += 1;
          if (others.length === 1) surprise(rows, known, one, two, others[0] as number);
          else surprise(rows, known, side === 0 ? known - 1 : (now[side - 1] as number), 0, 0);
          now[side] = known;
        }
        index[face * 3 + side] = (now[side] as number) - 1;
      }
      before = [...now];
    }
    return toGeometry(rows, index, count, atlas);
  });

  const root = new Group();
  for (const { at, mesh, name, size, turn } of nodes) {
    const object = mesh === undefined ? new Object3D() : new Mesh(geometries[mesh]);
    object.name = name;
    object.position.fromArray(at);
    object.quaternion.fromArray(turn);
    object.scale.fromArray(size);
    root.add(object);
  }
  return root;
}

function toGeometry(
  rows: Int32Array,
  index: Uint16Array | Uint32Array,
  count: number,
  atlas: boolean,
) {
  const position = new Float32Array(count * 3);
  // Four bytes instead of three, because graphics cards want them aligned.
  const normal = new Int8Array(count * 4);
  const color = new Uint8Array(count * 4);
  const uv = new Uint16Array(atlas ? count * 2 : 0);
  for (let i = 0; i < count; i++) {
    const row = (i + 1) * SIZE;
    for (let k = 0; k < 3; k++) {
      position[i * 3 + k] = (rows[row + k] as number) / GRID;
      normal[i * 4 + k] = rows[row + 3 + k] as number;
    }
    for (let k = 0; k < 4; k++) color[i * 4 + k] = rows[row + 6 + k] as number;
    for (let k = 0; atlas && k < 2; k++) uv[i * 2 + k] = rows[row + 10 + k] as number;
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("normal", new BufferAttribute(normal, 4, true));
  geometry.setAttribute("color", new BufferAttribute(color, 4, true));
  if (atlas) geometry.setAttribute("uv", new BufferAttribute(uv, 2, true));
  geometry.boundingBox = new Box3().setFromArray(position);
  geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new Sphere());
  return geometry;
}
