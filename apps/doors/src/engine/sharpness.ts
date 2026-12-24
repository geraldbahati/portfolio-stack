import { clamp, damp } from "./math";

/** Seconds a frame may take before it counts as slow. */
const LONG = 0.023;
/** A pause this long is the page being busy or hidden, and says nothing about drawing. */
const PAUSE = 0.2;
/** How many slow frames it takes to act. */
const PATIENCE = 45;
const STEP = 0.8;
const LEAST = 0.7;
/** Seconds to see whether fewer pixels helped. */
const TRIAL = 1;

/** Finds the sharpest picture a device can draw without dropping frames. */
export class Sharpness {
  private full = 1;
  private share = 1;
  private slow = 0;
  private pace = 0;
  private before = 0;
  private trial = 0;
  private settled = false;

  /** Canvas pixels per CSS pixel. */
  get ratio() {
    return Math.max(Math.min(LEAST, this.full), this.full * this.share);
  }

  /** The ratio to aim for on a screen of this size. */
  fit(full: number) {
    this.full = full;
  }

  /** Takes the length of every frame, and answers whether the ratio has to change. */
  observe(elapsed: number) {
    if (this.settled || elapsed > PAUSE) return false;
    this.pace = damp(this.pace, elapsed, 4, elapsed);
    if (this.trial > 0) {
      this.trial -= elapsed;
      if (this.trial > 0 || this.pace < this.before * 0.92) return false;
      // Something else sets the pace, such as a battery saver. The picture might as well be sharp.
      this.share /= STEP;
      this.settled = true;
      return true;
    }
    this.slow = clamp(this.slow + (elapsed > LONG ? 1 : -0.6), 0, PATIENCE);
    if (this.slow < PATIENCE || this.ratio <= LEAST) return false;
    this.slow = 0;
    this.before = this.pace;
    this.trial = TRIAL;
    this.share *= STEP;
    return true;
  }
}
