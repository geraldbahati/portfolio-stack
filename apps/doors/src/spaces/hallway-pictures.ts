import { CanvasTexture, Mesh, PlaneGeometry, type Scene } from "three";

import type { ModelSet } from "../engine/assets";
import { createInkMaterial, type SpaceLight } from "../engine/ink-material";
import { easeOutBack } from "../engine/math";
import type { SpaceContext } from "../engine/types";
import { FINDS, type Find } from "../lib/finds";
import type { HallwayInk } from "./hallway-ink";

const CELL = 192;
const COLUMNS = 3;
/** Metres from edge to edge. */
const SIDE = 0.31;
const PAPER = "#fbf9f4";
const INK = "#2a2438";

function draw(context: CanvasRenderingContext2D, { color, picture }: Find, found: boolean) {
  context.fillStyle = found ? color : PAPER;
  context.fillRect(0, 0, 64, 64);
  context.lineWidth = 2.4;
  context.lineCap = "round";
  context.lineJoin = "round";
  // Until then there is only a trace of it, as if it had been taken off the wall.
  context.globalAlpha = found ? 1 : 0.17;
  for (const { path, fill, line = INK } of picture) {
    const shape = new Path2D(path);
    context.fillStyle = found ? (fill ?? "") : INK;
    context.strokeStyle = found ? line : INK;
    if (fill && (found || fill === INK)) context.fill(shape);
    if (line) context.stroke(shape);
  }
  context.globalAlpha = 1;
}

/** Hangs a picture of everything that has been found into the frames beside the last door. */
export function createPictures(
  hall: ModelSet,
  scene: Scene,
  light: SpaceLight,
  ink: HallwayInk,
  { found, tweens }: SpaceContext,
) {
  const canvas = document.createElement("canvas");
  canvas.width = CELL * COLUMNS;
  canvas.height = (CELL * FINDS.length) / COLUMNS;
  const context = canvas.getContext("2d");
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  const { head, surface, uniforms, ...rest } = ink.surface(0);
  const material = createInkMaterial({
    light,
    ...rest,
    head: `${head} uniform sampler2D uPictures;`,
    // Behind glass, so no paint gets on them.
    surface: `${surface} albedo = texture(uPictures, vUv).rgb; unlit = 0.6; lettered = true;`,
    uniforms: { ...uniforms, uPictures: { value: texture } },
  });

  const pictures = FINDS.map((find, index) => {
    const [column, row] = [index % COLUMNS, Math.floor(index / COLUMNS)];
    const geometry = new PlaneGeometry(SIDE, SIDE);
    const { uv } = geometry.attributes;
    for (let corner = 0; corner < 4; corner++) {
      uv?.setXY(
        corner,
        (column + uv.getX(corner)) / COLUMNS,
        1 - (row + 1 - uv.getY(corner)) / (FINDS.length / COLUMNS),
      );
    }
    const mesh = new Mesh(geometry, material);
    mesh.position.copy(hall.part(`frame_${index}`).position);
    scene.add(mesh);
    return { find, column, row, mesh, hung: false };
  });
  type Picture = (typeof pictures)[number];

  function paint({ column, find, row }: Picture, isFound: boolean) {
    if (!context) return;
    context.setTransform(CELL / 64, 0, 0, CELL / 64, column * CELL, row * CELL);
    draw(context, find, isFound);
    texture.needsUpdate = true;
  }

  for (const picture of pictures) {
    picture.hung = found.has(picture.find.id);
    paint(picture, picture.hung);
  }

  return {
    /** Hangs up what has been found since. */
    update() {
      for (const picture of pictures) {
        if (picture.hung || !found.has(picture.find.id)) continue;
        picture.hung = true;
        paint(picture, true);
        void tweens.run((t) => picture.mesh.scale.setScalar(t), {
          duration: 0.6,
          ease: (t) => easeOutBack(t, 2),
        });
      }
    },
    dispose() {
      for (const { mesh } of pictures) mesh.geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
