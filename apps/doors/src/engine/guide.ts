import { clamp, damp } from "./math";

const HOLD = 0.3; // s a view holds a visitor who arrives with momentum
const PAUSE = 0.14; // s without input, then scrolling counts as a new gesture
// Scrolling for this long (s) at this speed (px/s) also gets past a view.
const INSIST = 1.1;
const HARD = 840;
const RISE = 300; // px/s on top of twice the lowest speed, which means a new flick
const MEMORY = 0.8; // s until an unfinished push is forgotten
// Pixels it takes to leave a view, and to leave the space at its end.
const NUDGE = 36;
const LEAVE = 200;
const LET_GO = 0.07; // s after the last scroll before the visitor is carried on
const FAR = 1300; // px; longer trips get faster, not longer
const RUSH = 2.2; // top speed on a scenic route, as a multiple of its pace

export interface Route {
  /** In pixels. */
  length: number;
  /** Stops in pixels, in order. An end without a stop leads out of the space. */
  views: readonly number[];
  /** Speed between two stops, in px/s. */
  pace: number;
  /** Takes a firm push to start, then runs by itself. Scrolling only speeds it up. */
  scenic?: boolean;
}

/**
 * Turns scrolling into a position on the rail and never leaves the visitor between two views.
 * Scrolling moves directly, letting go carries on to the next view, and a view absorbs leftover
 * momentum.
 */
export class Guide {
  /** Position in pixels. */
  at = 0;
  /** Requested view. Others on the way are skipped. */
  aim: number | null = null;
  still = false;
  heading = 1;
  private route: Route = { length: 1, views: [], pace: 1 };
  private speed = 0;
  /** Recent scroll speed in px/s, and its highest and lowest value at this view. */
  private flow = 0;
  private crest = 0;
  private ebb = 0;
  private idle = 0;
  private stay = 0;
  private push = 0;
  /** Whether the finger has been lifted since arriving at this view. */
  private lifted = false;
  private free = false;
  private haste = 1;

  /** Progress of leaving: up to 1 at the end, down to -1 at the start. */
  get leaving() {
    return this.still && this.outwards(Math.sign(this.push)) ? this.push / LEAVE : 0;
  }

  get goal() {
    return this.still ? this.at : this.next(this.heading);
  }

  /**
   * Sets a new route. Starts moving unless there is a view at `at`. `stayed` is the time in seconds
   * already spent there.
   */
  start(route: Route, at: number, stayed = 0) {
    const view = route.views.find((candidate) => Math.abs(candidate - at) < 0.5);
    this.route = route;
    this.at = view ?? at;
    this.speed = 0;
    this.heading = at >= route.length ? -1 : 1;
    this.land(view !== undefined);
    this.stay = stayed;
  }

  go(heading: number) {
    const onward = !this.still && heading === this.heading;
    const goal = this.next(heading, this.aim ?? (onward ? this.next(heading) : this.at));
    if (this.route.views.includes(goal)) this.visit(goal);
  }

  visit(view: number) {
    if (view === (this.still ? this.at : this.aim)) return;
    this.aim = view;
    this.haste = Math.max(1, Math.abs(view - this.at) / FAR);
    this.heading = Math.sign(view - this.at) || this.heading;
    this.still = false;
    this.speed = 0;
    this.idle = PAUSE;
  }

  /**
   * Call once per frame with the pixels scrolled and whether a finger is down. Returns the
   * direction in which the visitor leaves, or 0.
   */
  advance(scrolled: number, held: boolean, dt: number) {
    const rested = this.idle > PAUSE;
    this.flow = damp(this.flow, Math.abs(scrolled) / Math.max(dt, 1e-3), 12, dt);
    this.idle = scrolled === 0 ? this.idle + dt : 0;
    if (scrolled * this.heading < 0) this.wander();

    // Scrolling along does not speed up a trip to a requested view.
    let step = this.aim === null ? scrolled : 0;
    if (this.still) {
      this.stay += dt;
      this.crest = Math.max(this.crest, this.flow);
      // On short trips a flick may still be accelerating.
      this.ebb = this.stay > HOLD ? Math.min(this.ebb, this.flow) : this.flow;
      this.lifted ||= !held;
      const again = this.flow > this.ebb * 2 + RISE;
      const insists = this.stay > INSIST && this.flow > Math.max(HARD, this.crest / 2);
      const decided = held || (this.stay > HOLD && (rested || again || insists));
      this.free ||= this.lifted && decided;
      if (this.idle > MEMORY) this.push = 0;
      if (!this.free) return 0;
      this.push += scrolled;
      const heading = Math.sign(this.push);
      const out = this.outwards(heading);
      if (Math.abs(this.push) < (out || this.route.scenic ? LEAVE : NUDGE)) return 0;
      if (out) return heading;
      step = this.push;
      this.still = false;
    }

    if (step !== 0) this.heading = Math.sign(step);
    const goal = this.next(this.heading);
    const { pace, scenic } = this.route;
    const rests = this.idle > LET_GO;
    if (step !== 0 && !scenic) {
      this.speed = Math.min(pace, this.flow);
    } else if (this.aim !== null || (scenic ? !(held && rests) : !held && rests)) {
      const most = pace * (scenic ? clamp(this.flow / pace, 1, RUSH) : this.haste);
      // No braking in front of a door that leads out.
      const through = this.heading > 0 && !this.route.views.includes(goal);
      const braking = through
        ? Number.POSITIVE_INFINITY
        : Math.sqrt(3 * most * Math.abs(goal - this.at)) + 12;
      const slower = this.speed - pace * 2 * dt;
      this.speed = Math.min(
        Math.max(slower, Math.min(this.speed + most * 1.4 * dt, most)),
        braking,
      );
      step = this.heading * this.speed * dt;
    } else if (scenic) {
      step = 0;
    }
    this.at = this.heading > 0 ? Math.min(goal, this.at + step) : Math.max(goal, this.at + step);
    if (this.at !== goal) return 0;
    this.land(true);
    return this.route.views.includes(goal) ? 0 : this.heading;
  }

  private next(heading: number, from?: number) {
    if (from === undefined && this.aim !== null) return this.aim;
    const { views, length } = this.route;
    const at = from ?? this.at;
    return heading > 0
      ? (views.find((view) => view > at) ?? length)
      : (views.findLast((view) => view < at) ?? 0);
  }

  private wander() {
    this.aim = null;
    this.haste = 1;
  }

  private outwards(heading: number) {
    return (heading > 0 && this.at === this.route.length) || (heading < 0 && this.at === 0);
  }

  private land(still: boolean) {
    this.wander();
    this.still = still;
    this.lifted = false;
    this.free = false;
    this.crest = this.flow;
    this.ebb = this.flow;
    this.stay = 0;
    this.push = 0;
  }
}
