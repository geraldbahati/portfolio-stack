import { clamp, easeInOut } from "./math";

interface Tween {
  elapsed: number;
  duration: number;
  ease: (t: number) => number;
  step: (value: number) => void;
  done: () => void;
}

interface TweenOptions {
  duration: number;
  delay?: number;
  ease?: (t: number) => number;
}

/** Time-based animation driven by the frame loop, so it pauses whenever the page does. */
export class Tweens {
  private readonly active = new Set<Tween>();

  run(step: (value: number) => void, { duration, delay = 0, ease = easeInOut }: TweenOptions) {
    return new Promise<void>((resolve) => {
      this.active.add({ elapsed: -delay, duration, ease, step, done: resolve });
    });
  }

  update(dt: number) {
    for (const tween of this.active) {
      tween.elapsed += dt;
      if (tween.elapsed < 0) continue;
      const t = clamp(tween.elapsed / tween.duration);
      tween.step(tween.ease(t));
      if (t === 1) {
        this.active.delete(tween);
        tween.done();
      }
    }
  }

  clear() {
    this.active.clear();
  }
}
