// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GRID_CELL, mountGridPattern, surroundingCells } from "./grid-pattern";

let frames: FrameRequestCallback[] = [];
let onIntersect: IntersectionObserverCallback;

function flushFrame() {
  const queued = frames;
  frames = [];
  for (const callback of queued) callback(0);
}

function setVisible(isIntersecting: boolean) {
  onIntersect([{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver);
}

function movePointer(x: number, y: number, target: EventTarget = document.body) {
  const event = new Event("pointermove", { bubbles: true });
  Object.defineProperty(event, "clientX", { value: x });
  Object.defineProperty(event, "clientY", { value: y });
  target.dispatchEvent(event);
}

function mountGrid() {
  document.body.innerHTML = `
    <div data-grid-pattern-slot>
      <svg><g data-grid-highlights></g></svg>
    </div>
    <div class="grid-interaction-blocked"><span>blocked</span></div>
  `;
  const slot = document.querySelector<HTMLElement>("[data-grid-pattern-slot]") as HTMLElement;
  const svg = slot.querySelector("svg") as SVGSVGElement;
  const measure = vi.spyOn(svg, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    width: 320,
    height: 320,
  } as DOMRect);
  const cleanup = mountGridPattern(slot);
  return { svg, measure, cleanup };
}

function visibleCenters(svg: SVGSVGElement) {
  return [...svg.querySelectorAll("rect")]
    .filter(
      (rect) =>
        rect.getAttribute("display") !== "none" && rect.getAttribute("stroke-width") === "2",
    )
    .map((rect) => ({
      x: Math.floor(Number(rect.getAttribute("x")) / GRID_CELL),
      y: Math.floor(Number(rect.getAttribute("y")) / GRID_CELL),
    }));
}

describe("surroundingCells", () => {
  it("never includes the center and stays inside the radius", () => {
    const cells = surroundingCells(10, 4, 4, 1);
    expect(cells.length).toBeLessThanOrEqual(4);
    expect(cells.some((cell) => cell.x === 10 && cell.y === 4)).toBe(false);
    for (const cell of cells) {
      expect(Math.abs(cell.x - 10)).toBeLessThanOrEqual(1);
      expect(Math.abs(cell.y - 4)).toBeLessThanOrEqual(1);
    }
  });
});

describe("GRID_CELL", () => {
  it("matches the live 32px lattice", () => {
    expect(GRID_CELL).toBe(32);
  });
});

describe("mountGridPattern", () => {
  let cleanup: (() => void) | null = null;

  beforeEach(() => {
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
      frames.push(callback),
    );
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
        disconnect() {}
      },
    );
    document.elementFromPoint = vi.fn(() => document.body);
  });

  afterEach(() => {
    cleanup?.();
    cleanup = null;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("coalesces geometry reads to once per frame while preserving fast-move trail cells", () => {
    const mounted = mountGrid();
    cleanup = mounted.cleanup;
    setVisible(true);

    movePointer(16, 16);
    movePointer(48, 16);
    movePointer(80, 16);
    window.dispatchEvent(new Event("scroll"));

    expect(mounted.measure).not.toHaveBeenCalled();

    flushFrame();

    expect(mounted.measure).toHaveBeenCalledOnce();
    expect(visibleCenters(mounted.svg)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ]);
  });

  it("clears hover on blocked targets and drops pending samples on visibility detach", () => {
    const mounted = mountGrid();
    cleanup = mounted.cleanup;
    setVisible(true);

    movePointer(16, 16);
    flushFrame();
    expect(visibleCenters(mounted.svg)).toEqual([{ x: 0, y: 0 }]);

    const blockedChild = document.querySelector(".grid-interaction-blocked span") as HTMLElement;
    movePointer(48, 16, blockedChild);
    flushFrame();
    expect(mounted.measure).toHaveBeenCalledOnce();
    expect(visibleCenters(mounted.svg)).toEqual([]);

    movePointer(80, 16);
    setVisible(false);
    flushFrame();
    expect(mounted.measure).toHaveBeenCalledOnce();
    expect(visibleCenters(mounted.svg)).toEqual([]);

    movePointer(112, 16);
    flushFrame();
    expect(mounted.measure).toHaveBeenCalledOnce();
  });
});
