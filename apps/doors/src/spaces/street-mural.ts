import {
  CanvasTexture,
  Mesh,
  type Object3D,
  Path,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector4,
} from "three";

import { createHitArea } from "../engine/hit-area";
import { createInkMaterial, type SpaceLight } from "../engine/ink-material";
import { damp } from "../engine/math";
import type { ContactLink } from "../engine/types";
import { paintGlass, paintSide, paintTile, type Tile } from "./street-paint";

/** How many ways to get in touch there is room for. */
const PLACES = 6;

/** The side behind the door, in metres from where it begins and from its lower edge. */
const SIDE = { width: 5.04, height: 2.26 };
/** The middle of the rear wheel on it, and how much of it the arch covers. */
const WHEEL = { x: 3.56, y: -0.17, arch: 0.66 };
const PANES: readonly Tile[] = [
  ...[0, 1, 2, 3].map((index) => ({ x: index * 1.26 + 0.03, y: 1.13, width: 1.2, height: 1.12 })),
  { x: 0.03, y: 0.03, width: 1.32, height: 0.96 },
  { x: 1.41, y: 0.03, width: 1.32, height: 0.96 },
];

const GLASS = { width: 2.1, height: 1.35, corner: 0.2 };

/** Pixels per metre of what is painted. */
const FINE = { side: 340, glass: 440 };

/** Tiles in rows next to each other, on glass whose corners are round. */
function gridOf(count: number): Tile[] {
  const columns = count > 4 ? 3 : 2;
  const rows = Math.ceil(count / columns);
  const [edge, gap] = [0.055, 0.03];
  const width = (GLASS.width - edge * 2 - gap * (columns - 1)) / columns;
  const height = (GLASS.height - edge * 2 - gap * (rows - 1)) / rows;
  return Array.from({ length: count }, (_, index) => ({
    x: edge + (index % columns) * (width + gap),
    y: GLASS.height - edge - height - Math.floor(index / columns) * (height + gap),
    width,
    height,
  }));
}

function sideShape() {
  const { height, width } = SIDE;
  const { arch, x, y } = WHEEL;
  const half = Math.sqrt(arch ** 2 - y ** 2);
  const start = Math.atan2(-y, half);
  const shape = new Shape();
  shape.moveTo(0, 0);
  shape.lineTo(x - half, 0);
  shape.absarc(x, y, arch, Math.PI - start, start, true);
  shape.lineTo(width, 0);
  shape.lineTo(width, height);
  shape.lineTo(0, height);
  return shape;
}

function glassShape() {
  const { corner, height, width } = GLASS;
  const outline = new Path();
  outline.moveTo(corner, 0);
  for (const [x, y, start] of [
    [width - corner, corner, -0.5],
    [width - corner, height - corner, 0],
    [corner, height - corner, 0.5],
    [corner, corner, 1],
  ] as const) {
    outline.absarc(x, y, corner, start * Math.PI, (start + 0.5) * Math.PI, false);
  }
  return new Shape(outline.getPoints(6));
}

/** Something with a picture on it, parts of which light up. */
function createSurface(
  light: SpaceLight,
  shape: Shape,
  { width, height }: { width: number; height: number },
  fine: number,
) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * fine);
  canvas.height = Math.round(height * fine);
  const paint = new CanvasTexture(canvas);
  paint.anisotropy = 8;
  const tiles = Array.from({ length: PLACES }, () => new Vector4(-9, -9, 0, 0));
  const lit = tiles.map(() => 0);
  const material = createInkMaterial({
    light,
    unlit: 0.9,
    part: 0.62,
    uniforms: {
      uPaint: { value: paint },
      uSize: { value: new Vector2(width, height) },
      uTiles: { value: tiles },
      uShine: { value: lit },
    },
    varyings: ["vec2 vFlat"],
    head: /* glsl */ `
      uniform sampler2D uPaint;
      uniform vec2 uSize;
      uniform vec4 uTiles[${PLACES}];
      uniform float uShine[${PLACES}];
    `,
    local: "vFlat = position.xy;",
    surface: /* glsl */ `
      vec2 at = vFlat;
      float shining = 0.0;
      float others = 0.0;
      for (int i = 0; i < ${PLACES}; i++) {
        vec2 reach = uTiles[i].zw * 0.5;
        vec2 away = vFlat - uTiles[i].xy - reach;
        float here = step(max(abs(away.x) - reach.x, abs(away.y) - reach.y), 0.0) * uShine[i];
        at -= away * here * 0.07;
        shining += here;
        others = max(others, uShine[i]);
      }
      albedo = texture(uPaint, at / uSize).rgb * mix(1.0 - others * 0.3, 1.14, shining);
      glow = shining * 0.16;
      lettered = true;
    `,
  });
  const mesh = new Mesh(new ShapeGeometry(shape, 10), material);
  return {
    mesh,
    lit,
    /** Lets `draw` paint in pixels, and in tiles that are given in metres. */
    repaint(draw: (context: CanvasRenderingContext2D, onto: (tile: Tile) => Tile) => void) {
      const context = canvas.getContext("2d");
      if (!context) return;
      draw(context, ({ x, y, width: wide, height: high }) => ({
        x: x * fine,
        y: (height - y - high) * fine,
        width: wide * fine,
        height: high * fine,
      }));
      paint.needsUpdate = true;
    },
    /** Which parts light up. */
    mark(places: readonly Tile[]) {
      tiles.forEach((tile, index) => {
        const {
          x,
          y,
          width: wide,
          height: high,
        } = places[index] ?? { x: -9, y: -9, width: 0, height: 0 };
        tile.set(x, y, wide, high);
      });
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      paint.dispose();
    },
  };
}

const areaOf = (surface: Object3D, { x, y, width, height }: Tile) =>
  createHitArea(surface, [width, height, 0.02], [x + width / 2, y + height / 2, 0]);

/**
 * Every way to get in touch, painted on the bus: over the windows of its side, or on the windscreen
 * for those who stand in front of it with a phone.
 */
export function createMural(
  contacts: readonly ContactLink[],
  light: SpaceLight,
  side: Object3D,
  windscreen: Object3D,
) {
  const shown = contacts.slice(0, PLACES);
  const grid = gridOf(shown.length);
  const flank = createSurface(light, sideShape(), SIDE, FINE.side);
  const glass = createSurface(light, glassShape(), GLASS, FINE.glass);
  glass.mesh.position.set(-GLASS.width / 2, -GLASS.height / 2, 0);
  side.add(flank.mesh);
  windscreen.add(glass.mesh);

  flank.repaint((context, onto) => {
    const { width, height } = context.canvas;
    const wheel = { x: WHEEL.x * FINE.side, y: (SIDE.height - WHEEL.y) * FINE.side };
    const badge = { x: width * 0.925, y: height * 0.735, size: height * 0.3 };
    paintSide(context, width, height, wheel, badge);
    shown.forEach((contact, index) => {
      const pane = PANES[index];
      if (pane) paintTile(context, onto(pane), contact, { handles: true, wide: 1.3 });
    });
  });
  flank.mark(PANES.slice(0, shown.length));

  const places = shown.map((contact, index) => ({
    contact,
    aside: areaOf(flank.mesh, PANES[index] as Tile),
    ahead: areaOf(glass.mesh, grid[index] as Tile),
    hovered: false,
  }));

  let faces: boolean | null = null;

  return {
    places,
    /** Says whether the visitor stands in front of the windscreen, and not at the side. */
    face(ahead: boolean, name: string) {
      if (ahead === faces) return;
      faces = ahead;
      glass.mark(ahead ? grid : []);
      glass.repaint((context, onto) => {
        const { width, height } = context.canvas;
        paintGlass(context, width, height, ahead ? undefined : name);
        if (!ahead) return;
        shown.forEach((contact, index) => {
          paintTile(context, onto(grid[index] as Tile), contact, { handles: false, wide: 1 });
        });
      });
    },
    update(dt: number) {
      places.forEach(({ hovered }, index) => {
        const lit = damp(flank.lit[index] ?? 0, hovered ? 1 : 0, 12, dt);
        flank.lit[index] = lit;
        glass.lit[index] = lit;
      });
    },
    dispose() {
      flank.dispose();
      glass.dispose();
      for (const { ahead, aside } of places) {
        ahead.geometry.dispose();
        aside.geometry.dispose();
      }
    },
  };
}
