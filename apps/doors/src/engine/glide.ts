import { damp } from "./math";

/** Follows a number without ever starting, stopping or turning round with a jerk. */
export class Glide {
  private readonly steps: [number, number, number];

  constructor(at: number) {
    this.steps = [at, at, at];
  }

  get value() {
    return this.steps[2];
  }

  jump(to: number) {
    this.steps.fill(to);
  }

  follow(goal: number, rate: number, dt: number) {
    let ahead = goal;
    for (const [index, step] of this.steps.entries()) {
      ahead = damp(step, ahead, rate, dt);
      this.steps[index] = ahead;
    }
    return ahead;
  }
}
