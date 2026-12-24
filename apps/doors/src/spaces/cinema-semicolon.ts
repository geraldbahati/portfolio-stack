import { CatmullRomCurve3, ExtrudeGeometry, Mesh, Path, Shape, Vector3 } from "three";

import { createHitArea } from "../engine/hit-area";
import { createInkMaterial, type SpaceLight } from "../engine/ink-material";
import { TAU } from "../engine/math";
import type { Hotspot, SpaceContext } from "../engine/types";

/** From the open space on the left of the screen up over its top, which is where a phone looks. */
const DRIFT = new CatmullRomCurve3(
  [
    [-13, 2.6, -8],
    [-9.6, 5.2, -6.6],
    [-7, 7.6, -7.4],
    [-3.2, 9, -8.4],
    [1.6, 9.8, -9],
  ].map(([x, y, z]) => new Vector3(x, y, z)),
);
/** Seconds for the way there and back. */
const ROUND = 52;

function semicolon() {
  const dot = new Shape(new Path().absarc(0, 0.46, 0.26, 0, TAU).getPoints(20));
  const comma = new Shape();
  comma.moveTo(-0.27, 0.02);
  comma.lineTo(0.27, 0.02);
  comma.lineTo(0.27, -0.28);
  comma.quadraticCurveTo(0.24, -0.68, -0.2, -0.84);
  comma.lineTo(-0.31, -0.62);
  comma.quadraticCurveTo(-0.06, -0.54, -0.03, -0.42);
  comma.lineTo(-0.27, -0.42);
  comma.closePath();
  return new ExtrudeGeometry([dot, comma], {
    depth: 0.26,
    bevelSize: 0.045,
    bevelThickness: 0.045,
    bevelSegments: 2,
    curveSegments: 10,
  }).translate(0, 0.17, -0.13);
}

/** The one that everybody was looking for. It drifts past the wreck, tumbling over and over. */
export function createSemicolon(light: SpaceLight, { burst, find, tweens }: SpaceContext) {
  const material = createInkMaterial({ light, color: "#ffd35c", part: 0.37, unlit: 0.35 });
  const mesh = new Mesh(semicolon(), material);
  mesh.scale.setScalar(1.25);
  let whirl = 0;

  const hotspot: Hotspot = {
    object: createHitArea(mesh, [1, 1.7, 1]),
    cursor: "press",
    label: "Catch the missing semicolon",
    onClick() {
      burst(";)", mesh.position);
      find("semicolon");
      void tweens.run(
        (t) => {
          whirl = t * TAU * 2;
        },
        { duration: 1.6, ease: (t) => 1 - (1 - t) ** 3 },
      );
    },
  };

  return {
    mesh,
    hotspot,
    update(time: number, moves: boolean) {
      const along = moves ? 0.5 - Math.cos((time / ROUND) * TAU) / 2 : 0.4;
      DRIFT.getPoint(along, mesh.position);
      mesh.rotation.set(
        Math.sin(time * 0.31) * 0.5,
        Math.sin(time * 0.23) * 0.9 + whirl,
        moves ? time * 0.4 : -0.3,
      );
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
