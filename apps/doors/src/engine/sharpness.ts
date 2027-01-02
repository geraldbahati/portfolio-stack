import { clamp, damp } from "./math";

const SLOW_FRAME = 0.023; // s
const PAUSE = 0.2; // s; longer gaps mean the page was busy or hidden
const PATIENCE = 45; // slow frames before it reacts
const STEP = 0.8;
const MIN_RATIO = 0.7;
const TRIAL = 1; // s to find out whether fewer pixels help

/** Lowers the resolution until the device stops dropping frames. */
export class Sharpness {
  private full = 1;
  private share = 1;
  private slow = 0;
  private pace = 0;
  private before = 0;
  private trial = 0;
  private settled = false;
  private frames = 0;
  private seconds = 0;

  /** Average frame rate and resolution. Empty during the first second. */
  get summary() {
    const { frames, full, ratio, seconds } = this;
    if (seconds < 1) return {};
    return { fps: Math.round(frames / seconds), sharpness: Math.round((ratio / full) * 100) / 100 };
  }

  /** Canvas pixels per CSS pixel. */
  get ratio() {
    return Math.max(Math.min(MIN_RATIO, this.full), this.full * this.share);
  }

  fit(full: number) {
    this.full = full;
  }

  /** Takes the duration of every frame and returns whether the ratio has changed. */
  observe(elapsed: number) {
    if (elapsed > PAUSE) return false;
    this.frames += 1;
    this.seconds += elapsed;
    if (this.settled) return false;
    this.pace = damp(this.pace, elapsed, 4, elapsed);
    if (this.trial > 0) {
      this.trial -= elapsed;
      if (this.trial > 0 || this.pace < this.before * 0.92) return false;
      // Fewer pixels did not help, so something else sets the frame rate, such as a battery saver.
      this.share /= STEP;
      this.settled = true;
      return true;
    }
    this.slow = clamp(this.slow + (elapsed > SLOW_FRAME ? 1 : -0.6), 0, PATIENCE);
    if (this.slow < PATIENCE || this.ratio <= MIN_RATIO) return false;
    this.slow = 0;
    this.before = this.pace;
    this.trial = TRIAL;
    this.share *= STEP;
    return true;
  }
}
