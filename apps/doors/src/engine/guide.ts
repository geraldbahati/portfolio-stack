import { clamp, damp } from "./math";

/** Seconds a view holds on to a visitor who arrives with momentum. */
const HOLD = 0.3;
/** Seconds without scrolling, after which more of it is a new decision. */
const PAUSE = 0.14;
/** Seconds of scrolling hard against a view that are a decision too, and the pixels per second. */
const INSIST = 1.1;
const HARD = 840;
/** Pixels per second beyond twice the least of a flick's momentum that are another flick. */
const RISE = 300;
/** Seconds after which a half-hearted push is forgotten. */
const MEMORY = 0.8;
/** Pixels that carry a visitor away from a view, and out through the end of a rail. */
const NUDGE = 36;
const LEAVE = 200;
/** Seconds after the last scroll before a visitor is carried on. */
const LET_GO = 0.07;
/** Pixels to a view from which on it takes no longer to get there. */
const FAR = 1300;
/** How many times faster scrolling can carry them on a scenic route. */
const RUSH = 2.2;

export interface Route {
  /** Pixels from one end to the other. */
  length: number;
  /** Where there is something to look at, in pixels and in order. An end without a view leads out. */
  views: readonly number[];
  /** Pixels per second at which a visitor is carried from one view to the next. */
  pace: number;
  /** It takes a decision to set off, and then visitors are carried all the way, faster if they scroll. */
  scenic?: boolean;
}

/**
 * Carries visitors from view to view, so that nobody is left standing between two. Scrolling moves
 * them directly, letting go takes them on, and a view catches whatever momentum is left.
 */
export class Guide {
  /** Where the visitor is heading for right now, in pixels. */
  at = 0;
  /** The view that somebody has asked for, past any others on the way. */
  aim: number | null = null;
  /** Whether they are standing at a view rather than on their way to one. */
  still = false;
  heading = 1;
  private route: Route = { length: 1, views: [], pace: 1 };
  private speed = 0;
  /** Pixels per second scrolled lately, and the most and the least of it at this view. */
  private flow = 0;
  private crest = 0;
  private ebb = 0;
  private idle = 0;
  private stay = 0;
  private push = 0;
  /** Whether the finger that brought them to this view has left the glass since. */
  private lifted = false;
  private free = false;
  private haste = 1;

  /** How close the visitor is to leaving: up to 1 ahead, down to -1 through the start. */
  get leaving() {
    return this.still && this.outwards(Math.sign(this.push)) ? this.push / LEAVE : 0;
  }

  /** Where the visitor is going to come to rest, or is resting already. */
  get goal() {
    return this.still ? this.at : this.next(this.heading);
  }

  /**
   * Puts the visitor on a route. Unless there is something to look at, they start to move. A view
   * they have `stayed` at for some seconds already does not hold on to them any longer.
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

  /** Sets off for the view next to the one that the visitor is at, or on the way to. */
  go(heading: number) {
    const onward = !this.still && heading === this.heading;
    const goal = this.next(heading, this.aim ?? (onward ? this.next(heading) : this.at));
    if (this.route.views.includes(goal)) this.visit(goal);
  }

  /** Sets off for a view, wherever it is. */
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
   * Takes the pixels scrolled in this frame, and whether a finger is still on the glass. Answers the
   * direction in which the visitor leaves, or 0.
   */
  advance(scrolled: number, held: boolean, dt: number) {
    const rested = this.idle > PAUSE;
    this.flow = damp(this.flow, Math.abs(scrolled) / Math.max(dt, 1e-3), 12, dt);
    this.idle = scrolled === 0 ? this.idle + dt : 0;
    if (scrolled * this.heading < 0) this.wander();

    // Whoever scrolls along on the way to what they asked for is being taken there already.
    let step = this.aim === null ? scrolled : 0;
    if (this.still) {
      this.stay += dt;
      this.crest = Math.max(this.crest, this.flow);
      // Short ways end while a flick is still gaining speed.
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
      // Nobody stops at a door that they are walking through.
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

  /** The view that was asked for, or else the next one that way, or the end of the rail. */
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
