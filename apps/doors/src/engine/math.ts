export const TAU = Math.PI * 2;

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;

/** Position of `value` between `start` and `end`, clamped to 0..1. */
export const span = (value: number, start: number, end: number) =>
  clamp((value - start) / (end - start));

export function smooth(value: number, start = 0, end = 1) {
  const t = span(value, start, end);
  return t * t * (3 - 2 * t);
}

/** Frame-rate independent exponential approach. Higher `rate` arrives sooner. */
export const damp = (current: number, target: number, rate: number, dt: number) =>
  lerp(target, current, Math.exp(-rate * dt));

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOutBack = (t: number, overshoot = 1.70158) =>
  1 + (overshoot + 1) * (t - 1) ** 3 + overshoot * (t - 1) ** 2;

/** Small deterministic generator, so scattered props land in the same place on every visit. */
export function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
