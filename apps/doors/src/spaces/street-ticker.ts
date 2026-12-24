import { Color, DataTexture, Mesh, type Object3D, PlaneGeometry, RedFormat } from "three";

import { createInkMaterial, type SpaceLight } from "../engine/ink-material";

const COLUMNS = 64;
const ROWS = 7;
const PITCH = 0.0334;
/** Seconds that a long text takes per column, and that a new one takes per row to roll in. */
const PACE = 0.04;
const ROLL = 0.035;
/** Columns between the end of a long text and its next beginning. */
const GAP = 22;

/** Letters five lamps wide. Every byte is a column with its lowest bit on top. */
const LETTERS: Record<string, string> = {
  " ": "0000000000",
  "!": "00005f0000",
  "+": "08083e0808",
  "-": "0808080808",
  ".": "0000606000",
  "/": "2010080402",
  "0": "3e5149453e",
  "1": "00427f4000",
  "2": "7249494946",
  "3": "2141494d33",
  "4": "1814127f10",
  "5": "2745454539",
  "6": "3c4a494931",
  "7": "4121110907",
  "8": "3649494936",
  "9": "464949291e",
  ":": "0000140000",
  "@": "3e415d594e",
  _: "4040404040",
  A: "7c1211127c",
  B: "7f49494936",
  C: "3e41414122",
  D: "7f4141413e",
  E: "7f49494941",
  F: "7f09090901",
  G: "3e41415173",
  H: "7f0808087f",
  I: "00417f4100",
  J: "2040413f01",
  K: "7f08142241",
  L: "7f40404040",
  M: "7f021c027f",
  N: "7f0408107f",
  O: "3e4141413e",
  P: "7f09090906",
  Q: "3e4151215e",
  R: "7f09192946",
  S: "2649494932",
  T: "03017f0103",
  U: "3f4040403f",
  V: "1f2040201f",
  W: "3f4038403f",
  X: "6314081463",
  Y: "0304780403",
  Z: "6159494d43",
};

const AMBER = "#ffb02e";

function columnsOf(text: string) {
  const columns = [...text.toUpperCase()].flatMap((letter) => {
    const code = LETTERS[letter] ?? LETTERS[" "] ?? "";
    return [...(code.match(/../g) ?? []).map((byte) => Number.parseInt(byte, 16)), 0];
  });
  return columns.slice(0, -1);
}

/** The sign over the windscreen that says where the bus goes, in lamps. */
export function createTicker(light: SpaceLight, sign: Object3D, still: boolean) {
  const dots = new Uint8Array(COLUMNS * ROWS);
  const texture = new DataTexture(dots, COLUMNS, ROWS, RedFormat);
  const color = { value: new Color(AMBER) };
  const material = createInkMaterial({
    light,
    unlit: 1,
    part: 0,
    uniforms: { uDots: { value: texture }, uLamp: color },
    head: "uniform sampler2D uDots; uniform vec3 uLamp;",
    surface: /* glsl */ `
      vec2 cell = vUv * vec2(${COLUMNS}.0, ${ROWS}.0);
      float on = texture(uDots, (floor(cell) + 0.5) / vec2(${COLUMNS}.0, ${ROWS}.0)).r;
      float bulb = smoothstep(0.52, 0.34, length(fract(cell) - 0.5));
      bulb = mix(bulb, 0.72, smoothstep(0.22, 0.5, fwidth(cell.x)));
      albedo = mix(vec3(0.06, 0.03, 0.11), uLamp, bulb * mix(0.12, 1.0, on));
      glow = on * bulb * 0.45;
    `,
  });
  const mesh = new Mesh(new PlaneGeometry(COLUMNS * PITCH, ROWS * PITCH), material);
  mesh.position.z = 0.004;
  sign.add(mesh);

  let shown = "";
  let columns: number[] = [];
  let before: number[] = [];
  let clock = 0;
  let next = AMBER;

  /** What stands in a column after so many seconds, as far as the text has rolled in. */
  function columnAt(text: readonly number[], column: number, moved: number) {
    if (text.length <= COLUMNS) return text[column - ((COLUMNS - text.length) >> 1)] ?? 0;
    return text[(column + moved) % (text.length + GAP)] ?? 0;
  }

  function draw() {
    const rolled = still ? ROWS : Math.min(ROWS, Math.floor(clock / ROLL));
    const seconds = Math.max(0, clock - 1);
    // Without motion a long text is shown page by page.
    const moved = still ? Math.floor(seconds / 1.6) * (COLUMNS - 4) : Math.floor(seconds / PACE);
    for (let column = 0; column < COLUMNS; column++) {
      const now = columnAt(columns, column, moved) << (ROWS - rolled);
      const bits = now | (columnAt(before, column, 0) >> rolled);
      for (let row = 0; row < ROWS; row++) {
        dots[(ROWS - 1 - row) * COLUMNS + column] = (bits >> row) & 1 ? 255 : 0;
      }
    }
    texture.needsUpdate = true;
  }

  return {
    show(text: string, lamps = AMBER) {
      if (text === shown) return;
      shown = text;
      before = columns;
      columns = columnsOf(text);
      next = lamps;
      clock = 0;
    },
    update(dt: number) {
      const rolls = clock < ROLL * (ROWS + 1);
      clock += dt;
      if (still || clock > (ROLL * ROWS) / 2) color.value.set(next);
      if (rolls || columns.length > COLUMNS) draw();
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}

export type Ticker = ReturnType<typeof createTicker>;
