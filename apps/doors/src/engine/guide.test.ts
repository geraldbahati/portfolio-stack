import { describe, expect, it } from "vitest";

import { Guide, type Route } from "./guide";

const FRAME = 1 / 60;
const route: Route = { length: 3000, views: [1000, 2000, 3000], pace: 900 };

/** Scrolls some pixels in every frame, and answers the way out when the visitor takes it. */
function scroll(
  guide: Guide,
  seconds: number,
  pixels: (frame: number) => number = () => 0,
  held = false,
) {
  for (let frame = 0; frame * FRAME < seconds; frame++) {
    const out = guide.advance(pixels(frame), held, FRAME);
    if (out !== 0) return out;
  }
  return 0;
}

const flick = (frame: number) => (frame < 90 ? 130 * Math.exp(-frame / 18) : 0);

function standingAt(at: number) {
  const guide = new Guide();
  guide.start(route, at);
  scroll(guide, 1);
  return guide;
}

describe("guide", () => {
  it("carries a visitor who arrives to the first view without any scrolling", () => {
    const guide = new Guide();
    guide.start(route, 0);
    scroll(guide, 0.5);
    expect(guide.at).toBeGreaterThan(100);
    scroll(guide, 2);
    expect(guide.at).toBe(1000);
  });

  it("goes one view further with one flick, however hard", () => {
    const guide = standingAt(1000);
    scroll(guide, 4, flick);
    expect(guide.at).toBe(2000);
  });

  it.each([
    ["flick", flick, false],
    ["hard flick", (frame: number) => 260 * Math.exp(-frame / 30), false],
    ["flick on a faster screen", (frame: number) => (frame % 3 ? 0 : flick(frame)), false],
    ["swipe that pauses halfway", (frame: number) => (frame % 30 < 12 ? 20 : 0), true],
  ])("goes no further than one view with one %s, however close they are", (_, pixels, held) => {
    const guide = new Guide();
    guide.start({ length: 900, views: [160, 320, 480], pace: 560 }, 160);
    scroll(guide, 1);
    scroll(guide, 4, pixels, held);
    expect(guide.at).toBe(320);
  });

  it("knows where it is taking a visitor as soon as they have decided to go", () => {
    const guide = standingAt(1000);
    scroll(guide, 0.1, () => 5);
    expect(guide.goal).toBe(1000);
    scroll(guide, 0.1, () => 20);
    expect(guide.goal).toBe(2000);
  });

  it("goes on with a second flick that follows the first", () => {
    const guide = standingAt(1000);
    scroll(guide, 1, flick);
    scroll(guide, 4, flick);
    expect(guide.at).toBe(3000);
  });

  it.each([0.1, 0.2, 0.5])("never gets stuck when a wheel clicks every %s seconds", (every) => {
    const clicks = (frame: number) => (frame % Math.round(every / FRAME) === 0 ? 100 : 0);
    const guide = standingAt(1000);
    scroll(guide, 4, clicks);
    expect(guide.at).toBe(3000);
  });

  it("passes view after view for somebody who does not stop scrolling", () => {
    const guide = standingAt(1000);
    scroll(guide, 5, () => 40);
    expect(guide.at).toBe(3000);
  });

  it("stays when a view is only brushed", () => {
    const guide = standingAt(2000);
    scroll(guide, 2, (frame) => (frame < 4 ? 5 : 0));
    expect(guide.at).toBe(2000);
  });

  it("takes a decision to set off on a scenic way", () => {
    const guide = new Guide();
    guide.start({ length: 3000, views: [0], pace: 900, scenic: true }, 0);
    scroll(guide, 1);
    scroll(guide, 1, (frame) => (frame < 3 ? 40 : 0));
    expect(guide.at).toBe(0);
    expect(scroll(guide, 6, (frame) => (frame < 3 ? 90 : 0))).toBe(1);
  });

  it.each([
    ["a trackpad", 1, 60],
    ["a mouse wheel", 5, 120],
  ])("goes faster on a scenic way with %s, but never in a moment", (_, every, pixels) => {
    const after = (seconds: number, steps: (frame: number) => number) => {
      const guide = new Guide();
      guide.start({ length: 9000, views: [0], pace: 900, scenic: true }, 0);
      scroll(guide, 1);
      scroll(guide, 0.1, () => 60);
      scroll(guide, seconds, steps);
      return guide.at;
    };
    const carried = after(2, () => 0);
    const pushed = after(2, (frame) => (frame % every === 0 ? pixels : 0));
    expect(pushed).toBeGreaterThan(carried * 1.4);
    expect(pushed).toBeLessThan(carried * 2.5);
  });

  it("turns back halfway", () => {
    const guide = standingAt(1000);
    scroll(guide, 0.4, () => 25);
    expect(guide.at).toBeGreaterThan(1200);
    scroll(guide, 3, (frame) => (frame === 0 ? -60 : 0));
    expect(guide.at).toBe(1000);
  });

  it("leads out at an end without a view", () => {
    const guide = standingAt(1000);
    expect(scroll(guide, 4, (frame) => (frame === 0 ? -60 : 0))).toBe(-1);
  });

  it("keeps the visitor when a flick overshoots a view at the end", () => {
    const guide = standingAt(2000);
    expect(scroll(guide, 5, flick)).toBe(0);
    expect(guide.at).toBe(3000);
    expect(scroll(guide, 1, () => 60)).toBe(1);
  });

  it("walks to the neighbouring view on request, and nowhere without one", () => {
    const guide = standingAt(1000);
    guide.go(1);
    expect(scroll(guide, 4)).toBe(0);
    expect(guide.at).toBe(2000);
    guide.go(-1);
    scroll(guide, 4);
    guide.go(-1);
    scroll(guide, 4);
    expect(guide.at).toBe(1000);
  });

  it("goes past the views on the way to the one that was asked for", () => {
    const guide = standingAt(1000);
    guide.visit(3000);
    expect(scroll(guide, 2.5)).toBe(0);
    expect(guide.at).toBe(3000);
    guide.go(-1);
    guide.go(-1);
    scroll(guide, 2.5);
    expect(guide.at).toBe(1000);
  });

  it("counts from the view that was asked for, however far away it still is", () => {
    const guide = standingAt(1000);
    guide.visit(3000);
    scroll(guide, 0.3);
    guide.go(-1);
    scroll(guide, 2.5);
    expect(guide.at).toBe(2000);
  });

  it("takes somebody who scrolls along to what they asked for, but not somebody who turns back", () => {
    const guide = standingAt(1000);
    guide.visit(3000);
    scroll(guide, 0.3);
    scroll(guide, 2.5, (frame) => (frame < 3 ? 20 : 0));
    expect(guide.at).toBe(3000);
    guide.visit(1000);
    scroll(guide, 0.3);
    scroll(guide, 2.5, (frame) => (frame < 3 ? 20 : 0));
    expect(guide.at).toBe(3000);
  });
});
