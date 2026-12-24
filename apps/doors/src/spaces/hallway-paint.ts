import { type Color, type Ray, Vector3 } from "three";

import { clamp, damp } from "../engine/math";
import { BLOTS, type HallwayInk, SPLATS } from "./hallway-ink";

/** Metres per second at which paint runs over a door, and how far. */
const RUN = 4.6;
const REACH = 2.5;
/** Seconds in which it dries up again where nobody has been yet. */
const DRY = 0.9;

/** Metres between two drops that the pointer leaves on the walls, and how large they get. */
const APART = 0.34;
const DROP = 0.34;
/** Seconds until a drop has dried. */
const WET = 1.7;
const THIN = 0.5;

/** The same for what is left of a bug. It dries late, in this share of its time. */
const SPLAT = 0.24;
const STAINED = 9;
const FADING = 0.25;

interface Wash {
  color: Color;
  /** Where the doorway is, and which way it faces. */
  at: Vector3;
  facing: Vector3;
  /** 0..1: how much paint there is, and how much there should be. */
  amount: number;
  wanted: number;
  run: number;
}

const spot = new Vector3();

/** White until somebody comes close. Paint runs over a door from where it is touched, and dries again. */
export function createPaint(
  ink: HallwayInk,
  doors: readonly Pick<Wash, "color" | "at" | "facing">[],
) {
  const washes: Wash[] = doors.map((door) => ({ ...door, amount: 0, wanted: 0, run: 0 }));
  const drops = Array.from({ length: BLOTS - SPLATS - doors.length }, () => ({ age: WET }));
  const splats = Array.from({ length: SPLATS }, () => ({ age: STAINED }));
  const last = new Vector3(0, -99, 0);
  let next = 0;
  let newest = 0;

  /** Puts the brush down on a door, where the pointer is or else in the middle. */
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
    /** Leaves a drop of the nearest door's colour on the wall the pointer moves over. */
    drip(at: Vector3) {
      if (at.distanceTo(last) < APART) return;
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
    /** Leaves a stain that nobody can overlook. */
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
        if (drop.age >= WET) return;
        drop.age += dt;
        const share = clamp(drop.age / WET);
        const blot = ink.blots[washes.length + index];
        const pigment = ink.pigments[washes.length + index];
        if (blot) blot.w = DROP * (1 - (1 - share) ** 3);
        if (pigment) pigment.w = THIN * (1 - share) ** 1.5;
      });
      splats.forEach((splat, index) => {
        if (splat.age >= STAINED) return;
        splat.age += dt;
        const blot = ink.blots[BLOTS - SPLATS + index];
        const pigment = ink.pigments[BLOTS - SPLATS + index];
        if (blot) blot.w = SPLAT * (1 - Math.exp(-splat.age * 14));
        if (pigment) pigment.w = clamp((1 - splat.age / STAINED) / FADING);
      });
    },
  };
}
