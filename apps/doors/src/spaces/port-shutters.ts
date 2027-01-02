import {
  CanvasTexture,
  InstancedMesh,
  Matrix4,
  type Object3D,
  PlaneGeometry,
  Vector3,
} from "three";

import { createInkMaterial, type SpaceLight } from "../engine/ink-material";
import { clamp } from "../engine/math";
import type { Job } from "../lib/experience";

// Size of a shutter, height of its lower edge, and depth behind the front, in metres.
const WIDE = 5.66;
const HIGH = 2.44;
const SILL = 0.17;
const DEEP = 0.24;
const REST = 0.05; // share of an open shutter that stays visible
const SLATS = 19;

const FONT = '"Syne Variable", sans-serif';
const CREAM = "#fff6e2";
const INK = "#2a2438";
/** Steel and lettering colours, newest container first, as in blender/port.py. */
const PAINT = [
  ["#1f9159", CREAM],
  ["#ea5a2c", CREAM],
  ["#ffbd48", INK],
  ["#3a76d2", CREAM],
  ["#8145b3", CREAM],
] as const;

const PX_PER_METRE = 230;

const matrix = new Matrix4();
const shift = new Vector3();

function paint(context: CanvasRenderingContext2D, job: Job, [steel, ink]: readonly string[]) {
  const [width, height] = [WIDE * PX_PER_METRE, HIGH * PX_PER_METRE];
  context.fillStyle = steel as string;
  context.fillRect(0, 0, width, height);
  const slat = height / SLATS;
  for (let index = 0; index < SLATS; index++) {
    context.fillStyle = "rgb(20 10 50 / 0.16)";
    context.fillRect(0, (index + 1) * slat - slat * 0.13, width, slat * 0.13);
    context.fillStyle = "rgb(255 255 255 / 0.13)";
    context.fillRect(0, index * slat, width, slat * 0.2);
  }
  context.fillStyle = "rgb(20 10 50 / 0.34)";
  context.fillRect(0, height - slat * 0.62, width, slat * 0.62);

  const edge = 0.24 * PX_PER_METRE;
  const room = width - edge * 2;
  /** Font size at which the lines fill the width, up to `most` metres. */
  const fit = (lines: readonly string[], weight: number, most: number) => {
    context.font = `${weight} 100px ${FONT}`;
    const widest = Math.max(...lines.map((line) => context.measureText(line).width));
    return Math.min(most * PX_PER_METRE, (room / widest) * 100);
  };
  const write = (words: string, size: number, weight: number, y: number) => {
    context.font = `${weight} ${size}px ${FONT}`;
    context.fillText(words, edge, y);
  };
  context.fillStyle = ink as string;
  const name = fit(job.sign, 800, 0.62);
  const fact = fit([job.role], 700, 0.33);
  const [first, last] = [edge * 0.75 + fact * 0.75, height - slat - edge * 0.55];
  write(job.years, fact, 700, first);
  write(job.role, fact, 700, last);
  const middle = (first + last - fact * 0.75) / 2;
  write(job.sign[0], name, 800, middle - name * 0.14);
  write(job.sign[1], name, 800, middle + name * 0.86);
}

export function createShutters(
  jobs: readonly Job[],
  floors: readonly Object3D[],
  light: SpaceLight,
) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(WIDE * PX_PER_METRE);
  canvas.height = Math.round(HIGH * PX_PER_METRE) * jobs.length;
  const context = canvas.getContext("2d");
  if (context) {
    for (const [index, job] of jobs.entries()) {
      context.setTransform(1, 0, 0, 1, 0, (index * canvas.height) / jobs.length);
      paint(context, job, PAINT[index % PAINT.length] ?? PAINT[0]);
    }
  }
  const picture = new CanvasTexture(canvas);
  picture.anisotropy = 8;
  const open = jobs.map(() => 0);
  const material = createInkMaterial({
    light,
    uniforms: { uPicture: { value: picture }, uOpen: { value: open } },
    varyings: ["vec2 vPicture", "float vHeight"],
    head: `uniform sampler2D uPicture; uniform float uOpen[${jobs.length}];`,
    local: /* glsl */ `
      vPicture = vec2(uv.x, 1.0 - (float(gl_InstanceID) + 1.0 - uv.y) / ${jobs.length}.0);
      local.y += uOpen[gl_InstanceID] * ${(HIGH - REST).toFixed(2)};
      vHeight = local.y;
    `,
    surface: /* glsl */ `
      if (vHeight > ${(HIGH + 0.06).toFixed(2)}) discard;
      albedo = texture(uPicture, vPicture).rgb;
      unlit = 0.86;
      lettered = true;
    `,
  });
  const geometry = new PlaneGeometry(WIDE, HIGH).translate(0, HIGH / 2, 0);
  const mesh = new InstancedMesh(geometry, material, jobs.length);
  mesh.frustumCulled = false;

  return {
    mesh,
    /** How far each shutter is open, newest first. */
    open,
    update(lifted: number) {
      for (const [index, floor] of floors.entries()) {
        shift.set(0, SILL, -DEEP).applyQuaternion(floor.quaternion).add(floor.position);
        if (index === 0) shift.y += lifted;
        mesh.setMatrixAt(
          index,
          matrix.makeRotationFromQuaternion(floor.quaternion).setPosition(shift),
        );
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      mesh.dispose();
      material.dispose();
      picture.dispose();
    },
  };
}

/** How far a shutter is open if its container is `away` stops from the visitor. */
export const openAt = (away: number) => clamp((0.72 - Math.abs(away)) / 0.55);
