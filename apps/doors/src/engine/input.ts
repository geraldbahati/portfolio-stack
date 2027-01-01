import { Vector2 } from "three";

const LINE = 18;
const TOUCH_GAIN = 1.8;
const TAP_SLOP = 10;
const TURN = 45; // px sideways for the next exhibit
const TURN_PAUSE = 160; // ms without movement until another turn counts
const KEY_STEPS: Record<string, number> = {
  ArrowDown: 160,
  ArrowUp: -160,
  PageDown: 700,
  PageUp: -700,
  " ": 500,
};
const KEY_TURNS: Record<string, 1 | -1> = { ArrowRight: 1, ArrowLeft: -1 };

const PULL = 24; // px up or down to unfold or fold the label

/** Links, buttons, and the panels they are on. */
const isControl = (target: EventTarget | null) =>
  target instanceof Element && target.closest("a, button, .hud") !== null;

/** Text that is too long for its box and scrolls by itself. */
function isLong(target: EventTarget | null) {
  const text = target instanceof Element ? target.closest("[data-scrolls]") : null;
  return text !== null && text.scrollHeight > text.clientHeight;
}

const isHandle = (target: EventTarget | null) =>
  target instanceof Element && target.closest("[data-pulls]") !== null;

/** Turns wheel, touch, keyboard and pointer events into a scroll distance, turns and a pointer. */
export class Input {
  /** Normalised device coordinates of the pointer. */
  readonly pointer = new Vector2();
  readonly touch = window.matchMedia("(pointer: coarse)").matches;
  /** True until the pointer moves, and while it is over a control instead of the canvas. */
  onControl = true;
  held = false;
  onClick: () => void = () => undefined;
  onGesture: () => void = () => undefined;
  /** 1 for the next exhibit, -1 for the previous one. */
  onTurn: (direction: 1 | -1) => void = () => undefined;
  onPull: (up: boolean) => void = () => undefined;

  private travelled = 0;
  private touchX = 0;
  private touchY = 0;
  private sideways: boolean | null = null;
  private across = 0;
  private pulled = 0;
  private slid = 0;
  private slidAt = 0;
  private pressX = 0;
  private pressY = 0;
  private readonly events = new AbortController();

  constructor(private readonly surface: HTMLElement) {
    const { signal } = this.events;
    surface.addEventListener("wheel", this.onWheel, { signal, passive: false });
    surface.addEventListener("touchstart", this.onTouchStart, { signal, passive: true });
    surface.addEventListener("touchmove", this.onTouchMove, { signal, passive: false });
    surface.addEventListener("touchend", this.onTouchEnd, { signal, passive: true });
    surface.addEventListener("touchcancel", this.onTouchEnd, { signal, passive: true });
    surface.addEventListener("pointerdown", this.onPointerDown, { signal });
    surface.addEventListener("pointerup", this.onPointerUp, { signal });
    window.addEventListener("pointermove", this.onPointerMove, { signal, passive: true });
    window.addEventListener("keydown", this.onKey, { signal });
  }

  /** Scroll distance in pixels since the last call. */
  take() {
    const distance = this.travelled;
    this.travelled = 0;
    return distance;
  }

  dispose() {
    this.events.abort();
  }

  private readonly onWheel = (event: WheelEvent) => {
    if (event.ctrlKey || isLong(event.target)) return;
    event.preventDefault();
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
      this.slide(event.deltaX, event.timeStamp);
      return;
    }
    const unit = event.deltaMode === 1 ? LINE : event.deltaMode === 2 ? window.innerHeight : 1;
    this.travelled += Math.max(-260, Math.min(260, event.deltaY * unit));
  };

  /** Turns once per trackpad swipe, whatever its momentum. */
  private slide(distance: number, at: number) {
    const fresh = Math.abs(distance) > Math.abs(this.slid) * 2 + 8;
    if (fresh || at - this.slidAt > TURN_PAUSE) this.across = 0;
    this.slid = distance;
    this.slidAt = at;
    const before = Math.abs(this.across);
    this.across += distance;
    if (before < TURN && Math.abs(this.across) >= TURN) this.onTurn(this.across > 0 ? 1 : -1);
  }

  private readonly onTouchStart = (event: TouchEvent) => {
    this.touchX = event.touches[0]?.clientX ?? 0;
    this.touchY = event.touches[0]?.clientY ?? 0;
    this.sideways = null;
    this.across = 0;
    this.pulled = 0;
    this.held = true;
  };

  private readonly onTouchMove = (event: TouchEvent) => {
    if (event.touches.length > 1 || isLong(event.target)) return;
    event.preventDefault();
    const x = event.touches[0]?.clientX ?? this.touchX;
    const y = event.touches[0]?.clientY ?? this.touchY;
    const [right, down] = [this.touchX - x, this.touchY - y];
    if (this.sideways === null) {
      if (Math.hypot(right, down) < TAP_SLOP) return;
      this.sideways = Math.abs(right) > Math.abs(down);
    }
    if (this.sideways) this.across += right;
    else if (isHandle(event.target)) this.pulled += down;
    else this.travelled += down * TOUCH_GAIN;
    this.touchX = x;
    this.touchY = y;
  };

  private readonly onTouchEnd = (event: TouchEvent) => {
    if (event.touches.length > 0) return;
    this.held = false;
    if (Math.abs(this.across) >= TURN) this.onTurn(this.across > 0 ? 1 : -1);
    if (Math.abs(this.pulled) >= PULL) this.onPull(this.pulled > 0);
  };

  private readonly onKey = (event: KeyboardEvent) => {
    this.onGesture();
    const turn = KEY_TURNS[event.key];
    if (turn) this.onTurn(turn);
    const step = KEY_STEPS[event.key];
    if (step === undefined || isLong(event.target)) return;
    if (event.key === " " && isControl(event.target)) return;
    event.preventDefault();
    this.travelled += step;
  };

  private readonly onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== "touch") this.place(event);
  };

  private readonly onPointerDown = (event: PointerEvent) => {
    this.pressX = event.clientX;
    this.pressY = event.clientY;
    this.place(event);
  };

  private readonly onPointerUp = (event: PointerEvent) => {
    this.onGesture();
    const moved = Math.hypot(event.clientX - this.pressX, event.clientY - this.pressY);
    if (moved < TAP_SLOP && event.button === 0 && !this.onControl) this.onClick();
  };

  private place(event: PointerEvent) {
    this.onControl = isControl(event.target);
    const { width, height } = this.surface.getBoundingClientRect();
    this.pointer.set((event.clientX / width) * 2 - 1, 1 - (event.clientY / height) * 2);
  }
}
