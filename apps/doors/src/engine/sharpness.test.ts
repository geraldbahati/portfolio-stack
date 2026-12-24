import { describe, expect, it } from "vitest";

import { Sharpness } from "./sharpness";

/** Runs a minute of frames on a device that needs `frame(ratio)` seconds for each. */
function watch(frame: (ratio: number) => number) {
  const sharpness = new Sharpness();
  sharpness.fit(2);
  for (let time = 0; time < 60; ) {
    const elapsed = frame(sharpness.ratio);
    sharpness.observe(elapsed);
    time += elapsed;
  }
  return sharpness.ratio;
}

describe("sharpness", () => {
  it("stays at its best while frames are on time", () => {
    expect(watch(() => 1 / 60)).toBe(2);
  });

  it("gives up pixels until a slow graphics chip keeps up", () => {
    const frame = (ratio: number) => 0.004 + 0.01 * ratio ** 2;
    const ratio = watch(frame);
    expect(frame(ratio)).toBeLessThan(0.023);
    expect(ratio).toBeGreaterThan(1);
  });

  it("stays at its best when the screen itself is slow, as in a phone's low power mode", () => {
    expect(watch(() => 1 / 30)).toBe(2);
  });
});
