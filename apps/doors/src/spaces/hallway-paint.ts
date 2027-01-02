import { type Color, type Ray, Vector3 } from "three";

import { clamp, damp } from "../engine/math";
import { BLOTS, type HallwayInk, SPLATS } from "./hallway-ink";

// Paint spreads over a door at this speed (m/s), up to this radius (m).
const RUN = 4.6;
const REACH = 2.5;
const DRY = 0.9; // s until the paint on a door has faded

const DROP_SPACING = 0.34; // m
const DROP_RADIUS = 0.34; // m
const DROP_LIFE = 1.7; // s
const DROP_OPACITY = 0.5;

const SPLAT_RADIUS = 0.24; // m
const SPLAT_LIFE = 9; // s
const SPLAT_FADE = 0.25; // share of that time in which it fades

interface Wash {
  color: Color;
  at: Vector3;
  facing: Vector3;
  /** Current and target amount of paint, 0..1. */
  amount: number;
  wanted: number;
  run: number;
}

const spot = new Vector3();

export function createPaint(
  ink: HallwayInk,
  doors: readonly Pick<Wash, "color" | "at" | "facing">[],
) {
  const washes: Wash[] = doors.map((door) => ({ ...door, amount: 0, wanted: 0, run: 0 }));
  const drops = Array.from({ length: BLOTS - SPLATS - doors.length }, () => ({ age: DROP_LIFE }));
  const splats = Array.from({ length: SPLATS }, () => ({ age: SPLAT_LIFE }));
  const last = new Vector3(0, -99, 0);
  let next = 0;
  let newest = 0;

  /** Starts the paint on a door at the pointer, or in the middle. */
  function touch(index: number, ray?: Ray) {
    const { at, facing } = washes[index] as Wash;
    spot.copy(at).y += 1.2;
    if (ray) {
      const steep = ray.direction.dot(facing);
      const along = at.clone().sub(ray.origin).dot(facing) / steep;
      if (steep < 0 && along > 0) ray.at(along, spot);
    }
    const { x, y, z } = spot;
    ink.blots[index]?.set(x, y, z, 0);
  }

  return {
    want(index: number, amount: number, ray?: Ray) {
      const wash = washes[index] as Wash;
      if (amount > 0 && wash.run === 0) touch(index, ray);
      wash.wanted = amount;
    },
    drip(at: Vector3) {
      if (at.distanceTo(last) < DROP_SPACING) return;
      last.copy(at);
      const nearest = washes.reduce((best, wash) =>
        wash.at.distanceToSquared(at) < best.at.distanceToSquared(at) ? wash : best,
      );
      const index = washes.length + next;
      const { r, g, b } = nearest.color;
      ink.blots[index]?.set(at.x, at.y, at.z, 0);
      ink.pigments[index]?.set(r, g, b, 0);
      (drops[next] as { age: number }).age = 0;
      next = (next + 1) % drops.length;
    },
    splat({ x, y, z }: Vector3, { r, g, b }: Color) {
      const index = BLOTS - SPLATS + newest;
      ink.blots[index]?.set(x, y, z, 0);
      ink.pigments[index]?.set(r, g, b, 1);
      (splats[newest] as { age: number }).age = 0;
      newest = (newest + 1) % SPLATS;
    },
    update(dt: number) {
      washes.forEach((wash, index) => {
        const { color, wanted } = wash;
        const rate = wanted > wash.amount ? 7 : 1 / DRY;
        wash.amount =
          wanted > wash.amount
            ? damp(wash.amount, wanted, rate, dt)
            : Math.max(wanted, wash.amount - dt * rate);
        wash.run =
          wash.amount < 0.004 ? 0 : damp(wash.run, REACH * clamp(0.35 + wanted), RUN / REACH, dt);
        const blot = ink.blots[index];
        if (blot) blot.w = wash.run;
        ink.pigments[index]?.set(color.r, color.g, color.b, wash.amount);
      });
      drops.forEach((drop, index) => {
        if (drop.age >= DROP_LIFE) return;
        drop.age += dt;
        const share = clamp(drop.age / DROP_LIFE);
        const blot = ink.blots[washes.length + index];
        const pigment = ink.pigments[washes.length + index];
        if (blot) blot.w = DROP_RADIUS * (1 - (1 - share) ** 3);
        if (pigment) pigment.w = DROP_OPACITY * (1 - share) ** 1.5;
      });
      splats.forEach((splat, index) => {
        if (splat.age >= SPLAT_LIFE) return;
        splat.age += dt;
        const blot = ink.blots[BLOTS - SPLATS + index];
        const pigment = ink.pigments[BLOTS - SPLATS + index];
        if (blot) blot.w = SPLAT_RADIUS * (1 - Math.exp(-splat.age * 14));
        if (pigment) pigment.w = clamp((1 - splat.age / SPLAT_LIFE) / SPLAT_FADE);
      });
    },
  };
}
