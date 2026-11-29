// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initScrollFallback } from "./fallback";
import {
  bioBgOpacity,
  bioCtaProgress,
  bioImageProgress,
  getBioCharOpacity,
  heroScale,
  remap,
  TIMELINE,
} from "./timeline";

const CHAR_COUNT = 10;
const ROOT_HEIGHT = 2000;

let scrollY = 0;
let frames: FrameRequestCallback[] = [];
let onIntersect: IntersectionObserverCallback;
let onResize: ResizeObserverCallback;

function flushFrames() {
  const queued = frames;
  frames = [];
  for (const callback of queued) callback(0);
}

function scrollTo(y: number) {
  scrollY = y;
  window.dispatchEvent(new Event("scroll"));
  flushFrames();
}

function setVisible(isIntersecting: boolean) {
  onIntersect([{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver);
}

function mountHero() {
  const chars = Array.from(
    { length: CHAR_COUNT },
    (_, index) => `<span data-char-index="${index}">x</span>`,
  ).join("");
  document.body.innerHTML = `
    <div data-hero-bio>
      <div data-hero-scale></div>
      <section data-bio-section data-total-chars="${CHAR_COUNT}">
        <div data-bio-bg></div>
        <div data-bio-image></div>
        <p>${chars}</p>
        <div data-bio-cta></div>
      </section>
    </div>`;

  const root = document.querySelector<HTMLElement>("[data-hero-bio]") as HTMLElement;
  Object.defineProperty(root, "offsetHeight", { value: ROOT_HEIGHT });
  const measure = vi
    .spyOn(root, "getBoundingClientRect")
    .mockImplementation(() => ({ top: -scrollY }) as DOMRect);
  initScrollFallback(root);
  setVisible(true);
  flushFrames();
  return { measure };
}

function expectStateAt(progress: number) {
  const q = (selector: string) => document.querySelector<HTMLElement>(selector) as HTMLElement;
  const imageProgress = bioImageProgress(progress);
  const textProgress = remap(progress, TIMELINE.text.start, TIMELINE.text.end);
  const ctaProgress = bioCtaProgress(textProgress);

  expect(q("[data-hero-scale]").style.transform).toBe(
    `scale(${heroScale(progress)}) translateZ(0)`,
  );
  expect(q("[data-bio-image]").style.opacity).toBe(String(Math.min(1, imageProgress / 0.2)));
  expect(q("[data-bio-bg]").style.opacity).toBe(String(bioBgOpacity(progress)));
  expect(q("[data-bio-cta]").style.opacity).toBe(String(ctaProgress));
  document.querySelectorAll<HTMLElement>("[data-char-index]").forEach((el, index) => {
    expect(el.style.opacity).toBe(String(getBioCharOpacity(textProgress, index, CHAR_COUNT)));
  });
}

beforeEach(() => {
  scrollY = 0;
  frames = [];
  vi.stubGlobal("CSS", { supports: () => false });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  vi.stubGlobal("cancelAnimationFrame", () => {
    frames = [];
  });
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IntersectionObserverCallback) {
        onIntersect = callback;
      }
      observe() {}
    },
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: ResizeObserverCallback) {
        onResize = callback;
      }
      observe() {}
    },
  );
  Object.defineProperty(window, "scrollY", { configurable: true, get: () => scrollY });
  vi.spyOn(window, "matchMedia").mockReturnValue(
    Object.assign(new EventTarget(), { matches: false }) as unknown as MediaQueryList,
  );
});

afterEach(() => {
  setVisible(false);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("initScrollFallback", () => {
  it("renders the timeline in both directions and re-measures only after a resize", () => {
    const { measure } = mountHero();

    for (const y of [250, 600, 1000, 400, 0]) {
      scrollTo(y);
      expectStateAt(y / (ROOT_HEIGHT / 2));
    }
    expect(measure).toHaveBeenCalledOnce();

    onResize([], {} as ResizeObserver);
    scrollTo(500);
    expect(measure).toHaveBeenCalledTimes(2);
    expectStateAt(0.5);
  });

  it("settles the end state offscreen and ignores scrolling until the hero returns", () => {
    mountHero();

    scrollY = 5000;
    setVisible(false);
    expectStateAt(1);

    scrollY = 300;
    window.dispatchEvent(new Event("scroll"));
    expect(frames).toHaveLength(0);

    setVisible(true);
    flushFrames();
    expectStateAt(0.3);
  });
});
