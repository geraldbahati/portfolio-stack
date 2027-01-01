import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from "three";

import { createDoorsAudio, type DoorsAudio } from "./audio";
import { Crossing } from "./engine/crossing";
import { underFingertip } from "./engine/fingertip";
import { Guide } from "./engine/guide";
import { Input } from "./engine/input";
import { clamp, damp, smooth } from "./engine/math";
import { outlineOf } from "./engine/outline";
import type { Portal } from "./engine/portal";
import { applyPose, copyPose, createPose, type Pose } from "./engine/rail";
import { Sharpness } from "./engine/sharpness";
import { placeFarCamera, Stage } from "./engine/stage";
import { Tweens } from "./engine/tween";
import type {
  ContactLink,
  Film,
  Frame,
  Hotspot,
  Space,
  SpaceContext,
  SpaceFactory,
  SpaceId,
} from "./engine/types";
import type { FindId } from "./lib/finds";
import { report } from "./lib/trouble";
import type { Visit } from "./lib/visit";

const HEAD_START = 0.45; // s the door swings before the camera moves
const PAPER = "#fbf9f4";
const MAX_STEP = 1 / 20;
const SWAY = 0.035;
const HANDOVER = 0.9; // s without pointer sway while the 3D door replaces the sketch
const DEFAULT_PACE = 900; // px/s between two views
// A cut fades to blank paper and back (seconds).
const COVER = 0.4;
const UNCOVER = 0.7;
const JUMP = 2; // m per frame; more than that is a cut, not movement
const SHUT_AT = 0.84; // share of the way out after which the door falls shut
/** Music level per space while its doors are closed, 0..1. */
const MUSIC_LEVEL: Record<SpaceId, number> = {
  threshold: 0,
  hallway: 0.25,
  cinema: 1,
  port: 1,
  street: 1,
};

export interface DoorsHud {
  /** `passing` is true if the visitor is only on the way to another space. */
  onSpace: (space: Space, passing: boolean) => void;
  /**
   * `progress` is the current or requested rail position. `leaving` goes to 1 or -1 when scrolling
   * past an end.
   */
  onFrame: (space: Space, progress: number, leaving: number) => void;
  onHover: (hotspot: Hotspot | null) => void;
  /** The space being waited for, or null once it has loaded. */
  onWait: (id: SpaceId | null) => void;
  onFind: (id: FindId) => void;
  onBurst: (word: string, x: number, y: number) => void;
  onPull: (up: boolean) => void;
  /** Returns false if there is no label to fold. */
  fold: () => boolean;
}

interface DoorsOptions {
  canvas: HTMLCanvasElement;
  surface: HTMLElement;
  films: Promise<Film[]>;
  contacts: Promise<ContactLink[]>;
  found: Iterable<FindId>;
  factories: Record<SpaceId, () => Promise<SpaceFactory>>;
  hud: DoorsHud;
  visit: Visit;
}

export class DoorsApp {
  readonly audio: DoorsAudio = createDoorsAudio();
  readonly found: Set<FindId>;
  private readonly stage: Stage;
  private readonly input: Input;
  private readonly tweens = new Tweens();
  private readonly spaces = new Map<SpaceId, Space>();
  private readonly loads = new Map<SpaceId, Promise<Space>>();
  private readonly camera = new PerspectiveCamera(48, 1, 0.05, 900);
  private readonly farCamera = new PerspectiveCamera(48, 1, 0.05, 900);
  private readonly raycaster = new Raycaster();
  private readonly pose = createPose();
  private readonly pointer = new Vector2();
  private readonly context: SpaceContext;
  private readonly frame: Frame;
  private readonly reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private current: Space | null = null;
  private crossing: Crossing | null = null;
  private busy = false;
  /** Destination requested while it was loading or another crossing was running. */
  private wish: SpaceId | null = null;
  private progress = 0;
  private speed = 0; // m/s from scrolling
  private readonly guide = new Guide();
  private hovered: Hotspot | null = null;
  /** Hotspot of the link that is hovered or focused. */
  private linked: Hotspot | null = null;
  private handle = 0;
  private last = 0;
  private time = 0;
  private readonly sharpness = new Sharpness();

  constructor(private readonly options: DoorsOptions) {
    this.found = new Set(options.found);
    this.stage = new Stage(options.canvas);
    this.input = new Input(options.surface);
    this.input.onClick = () => this.click();
    this.input.onGesture = () => this.audio.unlock();
    this.input.onTurn = (direction) => this.turn(direction);
    this.input.onPull = (up) => options.hud.onPull(up);
    if (this.reducedMotion) this.stage.wobble = 0;
    this.context = {
      audio: this.audio,
      tweens: this.tweens,
      films: options.films,
      contacts: options.contacts,
      touch: this.input.touch,
      reducedMotion: this.reducedMotion,
      detail: this.input.touch || navigator.hardwareConcurrency <= 4 ? 0 : 1,
      found: this.found,
      find: (id) => {
        if (this.found.has(id)) return;
        this.found.add(id);
        options.hud.onFind(id);
      },
      burst: (word, at) => {
        const { width, height } = this.frame;
        const { x, y } = at.clone().project(this.camera);
        options.hud.onBurst(word, ((x + 1) / 2) * width, ((1 - y) / 2) * height);
      },
      open: (href) => {
        options.visit.follow(href);
        window.open(href, "_blank", "noopener");
      },
      visit: (view) => this.visit(view),
      travel: (to, through) => void this.travel(to, through),
      isReady: (space) => this.spaces.has(space),
    };
    this.frame = {
      dt: 0,
      time: 0,
      progress: 0,
      goal: 0,
      velocity: 0,
      width: 1,
      height: 1,
      pointer: this.pointer,
      ray: this.raycaster.ray,
      presence: 1,
    };
    window.addEventListener("resize", this.onResize);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.onResize();
  }

  get isTravelling() {
    return this.busy;
  }

  get space() {
    return this.current;
  }

  get pace() {
    return this.sharpness.summary;
  }

  /** Links on top of the canvas stand in for their hotspot. */
  point(hotspot: Hotspot | null) {
    this.linked = hotspot;
  }

  outline({ object }: Hotspot) {
    return outlineOf(object, this.camera, this.frame.width, this.frame.height);
  }

  /** Builds and compiles a space once, so opening its door does not stutter. */
  load(id: SpaceId): Promise<Space> {
    let pending = this.loads.get(id);
    if (!pending) {
      pending = this.options.factories[id]()
        .then((factory) => factory(this.context))
        .then(async (space) => {
          this.updateSpace(space, 0, 0);
          await Promise.all([this.stage.ready, this.stage.rehearse(space.scene, this.camera)]);
          this.spaces.set(id, space);
          return space;
        });
      pending.catch(() => this.loads.delete(id));
      this.loads.set(id, pending);
    }
    return pending;
  }

  /** Loads a space while the HUD shows that it is loading. Returns null if that fails. */
  private async reach(id: SpaceId) {
    this.options.hud.onWait(id);
    try {
      return await this.load(id);
    } catch (error) {
      report(error, `load ${id}`);
      return null;
    }
  }

  async start(id: SpaceId) {
    this.arrive(await this.load(id), 0);
    this.onVisibility();
  }

  async travel(to: SpaceId, through?: Portal) {
    const waiting = this.wish === to;
    this.wish = to;
    if (this.busy || waiting) return;
    const space = this.spaces.get(to) ?? (await this.reach(to));
    if (this.busy || this.wish !== to) return;
    this.wish = null;
    this.options.hud.onWait(null);
    const from = this.current;
    if (!space || !from || from === space) return;
    const entry = through ?? from.portals.find((portal) => portal.to === to);
    const exit = entry ? opposite(space, entry) : space.portals.find((door) => door.to === from.id);
    const [departure, arrival] = [createPose(), createPose()];
    if (!entry || !exit || !this.canWalk(from, space, entry, exit, departure, arrival)) {
      return this.cut(() => this.arrive(space, exit?.at ?? 0));
    }
    this.busy = true;
    try {
      const opening = from.swing?.(entry, true) ?? space.swing?.(exit, true);
      if (!from.swing) entry.open = 1;
      // No need to wait for a door that opens behind the visitor.
      if (opening && from.swing) {
        await this.tweens.run(() => undefined, { duration: HEAD_START });
      }
      entry.open = 1;
      exit.open = 1;
      const inside = entry.side(departure.position) < 0;
      const place = { pose: copyPose(this.pose), progress: this.progress };
      this.crossing = new Crossing(
        from,
        space,
        entry,
        exit,
        departure,
        arrival,
        inside && this.progress !== entry.at ? place : undefined,
        this.speed,
      );
    } finally {
      if (!this.crossing) this.settle();
    }
  }

  /** Writes the start and end pose, and returns whether the camera can move between them. */
  private canWalk(
    from: Space,
    to: Space,
    entry: Portal,
    exit: Portal,
    departure: Pose,
    arrival: Pose,
  ) {
    if (this.reducedMotion) return false;
    to.pose(exit.at, arrival, this.frame);
    from.pose(entry.at, departure, this.frame);
    if (entry.side(departure.position) > 0) copyPose(this.pose, departure);
    const away = entry.side(departure.position);
    // A pose far enough back can end up behind its own doorway.
    if (away * exit.side(arrival.position) >= 0) return false;
    return away < 0 || entry.inView(this.camera);
  }

  turn(direction: 1 | -1) {
    const { current } = this;
    if (this.busy || !current) return;
    if (current.turn) current.turn(direction);
    else this.guide.go(direction);
  }

  private visit(index: number) {
    const { current: space } = this;
    const view = space?.views[index];
    if (this.busy || !space || view === undefined) return;
    if (this.reducedMotion) void this.cut(() => this.stand(space, view), 2);
    else this.guide.visit(view * space.scrollLength);
  }

  private settle() {
    const { wish } = this;
    this.busy = false;
    this.wish = null;
    if (wish) void this.travel(wish);
  }

  private async shutBehind(crossing: Crossing) {
    const { from, to, entry, exit } = crossing;
    await (from.swing?.(entry, false) ?? to.swing?.(exit, false));
    if (this.crossing && this.crossing !== crossing) return;
    entry.open = 0;
    exit.open = 0;
  }

  private async cut(change: () => void, haste = 1) {
    this.busy = true;
    try {
      await this.tweens.run((t) => this.stage.setWash(PAPER, t), { duration: COVER / haste });
      change();
      this.busy = true;
      await this.tweens.run((t) => this.stage.setWash(PAPER, 1 - t), { duration: UNCOVER / haste });
    } finally {
      this.settle();
    }
  }

  private arrive(space: Space, progress: number) {
    const from = this.current;
    const asked = space.views[space.addressed ?? -1];
    this.crossing = null;
    this.busy = false;
    this.current = space;
    this.stand(space, (this.reducedMotion && asked) || progress);
    if (asked && !this.reducedMotion) this.guide.aim = asked * space.scrollLength;
    this.linked = null;
    this.setHovered(null);
    this.stage.rush = 0;
    if (from !== space) {
      from?.onLeave?.();
      space.onEnter?.();
      const passing = this.wish !== null && this.wish !== space.id;
      this.options.hud.onSpace(space, passing);
      if (!passing) this.options.visit.enter(space.id);
    }
  }

  private stand(space: Space, progress: number) {
    const { scrollLength: length, views, pace = DEFAULT_PACE, scenic } = space;
    // Nothing moves by itself with reduced motion, so start at a view.
    const at = this.reducedMotion ? closest(views, progress) : progress;
    const route = { length, views: views.map((view) => view * length), pace, scenic };
    this.guide.start(route, at * length, this.reducedMotion ? UNCOVER : 0);
    this.progress = at;
  }

  private readonly tick = (now: number) => {
    this.handle = requestAnimationFrame(this.tick);
    const elapsed = Math.max(0, now - this.last) / 1000;
    const dt = Math.min(elapsed, MAX_STEP);
    this.last = now;
    this.time += dt;
    const { current } = this;
    if (!current) return;

    this.scroll(current, dt);
    this.tweens.update(dt);
    const follow = 6 * smooth(this.time, HANDOVER, HANDOVER * 2);
    this.pointer.x = damp(this.pointer.x, this.input.pointer.x, follow, dt);
    this.pointer.y = damp(this.pointer.y, this.input.pointer.y, follow, dt);
    this.render(dt);
    if (this.sharpness.observe(elapsed)) this.resize();
  };

  private scroll(space: Space, dt: number) {
    const travelled = this.input.take();
    const before = this.progress;
    if (!this.busy) this.walk(space, travelled, dt);
    const speed = ((this.progress - before) * space.scrollLength) / Math.max(dt, 1e-4);
    this.frame.velocity = damp(this.frame.velocity, clamp(speed / 2600, -1, 1), 8, dt);
  }

  private walk(space: Space, travelled: number, dt: number) {
    const { guide, input } = this;
    const way = guide.advance(space.holds ? Math.min(0, travelled) : travelled, input.held, dt);
    if (way !== 0) return this.leave(space, way);
    if (this.reducedMotion && !guide.still) return this.step(space, guide.heading);
    this.progress = damp(this.progress, shareOf(space, guide.at), 5.5, dt);
  }

  /** Reduced motion: cuts to the next view, or leaves at the last one. */
  private step(space: Space, heading: number) {
    const { views } = space;
    const to =
      heading > 0
        ? views.find((view) => view > this.progress + 1e-4)
        : views.findLast((view) => view < this.progress - 1e-4);
    if (to !== undefined) void this.cut(() => this.stand(space, to), 2);
    else this.leave(space, heading);
  }

  private leave(space: Space, way: number) {
    const here = shareOf(space, this.guide.at);
    const portal = space.portals.find(({ at }) => Math.abs(at - here) < 1e-4);
    if (portal) void this.travel(portal.to, portal);
    else if (way > 0) void this.travel("hallway");
  }

  private listen({ id, music = 1, portals }: Space) {
    const through = portals.map(({ open, to }) => open * MUSIC_LEVEL[to]);
    this.audio.open(Math.max(MUSIC_LEVEL[id] * music, ...through));
  }

  private render(dt: number) {
    const { crossing, frame, stage } = this;
    frame.dt = dt;
    frame.time = this.time;

    if (crossing) {
      const finished = crossing.advance(dt, this.pose);
      const inside = crossing.crossed ? crossing.to : crossing.from;
      const outside = crossing.crossed ? crossing.from : crossing.to;
      this.current = inside;
      this.listen(inside);
      stage.rush = crossing.rush * 0.8;
      this.updateSpace(crossing.from, crossing.place, 1 - crossing.progress);
      this.updateSpace(crossing.to, crossing.exit.at, crossing.progress);
      applyPose(this.camera, this.pose);
      this.sway(inside, crossing.leaning);
      const doorway = crossing.crossed ? crossing.exit : crossing.entry;
      const beyond = crossing.crossed ? crossing.entry : crossing.exit;
      const visible = crossing.returned === 1 && doorway.inView(this.camera);
      this.draw(inside, visible ? outside : null, doorway, beyond);
      this.options.hud.onFrame(inside, crossing.exit.at, 0);
      if (!crossing.shutting && crossing.progress > (crossing.out ? SHUT_AT : 0.999)) {
        crossing.shutting = true;
        void this.shutBehind(crossing);
      }
      if (finished) {
        this.current = crossing.from;
        this.arrive(crossing.to, crossing.exit.at);
        this.settle();
      }
      return;
    }

    const space = this.current as Space;
    this.listen(space);
    this.updateSpace(space, this.progress, 1, shareOf(space, this.guide.goal));
    before.copy(this.pose.position);
    space.pose(this.progress, this.pose, frame);
    const moved = before.distanceTo(this.pose.position);
    this.speed = moved > JUMP ? 0 : damp(this.speed, moved / Math.max(dt, 1e-3), 20, dt);
    applyPose(this.camera, this.pose);
    this.sway(space);
    this.pick(space);
    const [peek] = space.portals
      .filter(({ open, to }) => open > 0.001 && this.spaces.has(to))
      .filter((portal) => portal.inView(this.camera))
      .sort((a, b) => b.open - a.open);
    const far = peek ? (this.spaces.get(peek.to) as Space) : null;
    const beyond = peek && far ? opposite(far, peek) : undefined;
    if (peek && far && beyond) {
      this.updateSpace(far, beyond.at, 0);
      this.draw(space, far, peek, beyond);
    } else {
      this.draw(space, null);
    }
    const { aim, leaving } = this.guide;
    const goal = aim === null ? this.progress : shareOf(space, aim);
    this.options.hud.onFrame(space, goal, this.busy ? 0 : leaving);
  }

  private updateSpace(space: Space, progress: number, presence: number, goal = progress) {
    this.frame.progress = progress;
    this.frame.goal = goal;
    this.frame.presence = presence;
    space.update(this.frame);
  }

  private draw(near: Space, far: Space | null, doorway?: Portal, beyond?: Portal) {
    if (far && doorway && beyond) {
      placeFarCamera(this.farCamera, this.camera, doorway, beyond);
      beyond.clip(this.farCamera.position, far.light.clip);
      this.stage.render(
        { space: near, camera: this.camera },
        { space: far, camera: this.farCamera, portal: doorway },
        this.time,
      );
      return;
    }
    this.stage.render({ space: near, camera: this.camera }, null, this.time);
  }

  private sway({ sway: turns = 1 }: Space, share = 1) {
    if (this.reducedMotion || this.input.touch) return;
    const x = this.pointer.x * SWAY * share;
    const y = this.pointer.y * SWAY * share;
    right.setFromMatrixColumn(this.camera.matrixWorld, 0);
    up.setFromMatrixColumn(this.camera.matrixWorld, 1);
    this.camera.position.addScaledVector(right, x * 2).addScaledVector(up, y);
    this.camera.rotateY(-x * turns);
    this.camera.rotateX(y * turns * 0.6);
    this.camera.updateMatrixWorld();
  }

  private pick(space: Space) {
    const { onControl, pointer, touch } = this.input;
    this.raycaster.setFromCamera(pointer, this.camera);
    if (this.busy) this.setHovered(null);
    else this.setHovered(this.linked ?? (touch || onControl ? null : this.hit(space)));
  }

  private hit(space: Space): Hotspot | null {
    let nearest = Number.POSITIVE_INFINITY;
    let found: Hotspot | null = null;
    for (const hotspot of space.hotspots) {
      if (hotspot.href || (hotspot.enabled && !hotspot.enabled())) continue;
      const [first] = this.raycaster.intersectObject(hotspot.object);
      if (first && first.distance < nearest) {
        nearest = first.distance;
        found = hotspot;
      }
    }
    return found;
  }

  private setHovered(hotspot: Hotspot | null) {
    if (hotspot === this.hovered) return;
    this.hovered?.onHover?.(false);
    this.hovered = hotspot;
    hotspot?.onHover?.(true);
    this.options.hud.onHover(hotspot);
  }

  private click() {
    const { current, input, camera } = this;
    if (this.busy || !current) return;
    this.raycaster.setFromCamera(input.pointer, camera);
    const hit = this.hit(current);
    const { clientWidth, clientHeight } = this.options.surface;
    const meant = input.touch
      ? underFingertip(current.hotspots, hit, input.pointer, camera, clientWidth, clientHeight)
      : hit;
    if (meant) meant.onClick?.();
    else if (!this.options.hud.fold()) current.close?.();
  }

  private readonly onResize = () => {
    const { clientWidth: width, clientHeight: height } = this.options.surface;
    if (width === 0 || height === 0) return;
    const budget = this.input.touch ? 1.7e6 : 3.6e6;
    this.sharpness.fit(Math.min(window.devicePixelRatio, 2, Math.sqrt(budget / (width * height))));
    this.camera.aspect = width / height;
    this.frame.width = width;
    this.frame.height = height;
    this.resize();
  };

  private resize() {
    const { clientWidth, clientHeight } = this.options.surface;
    this.stage.resize(clientWidth, clientHeight, this.sharpness.ratio);
  }

  private readonly onVisibility = () => {
    cancelAnimationFrame(this.handle);
    this.handle = 0;
    if (document.hidden) {
      this.audio.suspend();
      return;
    }
    this.audio.resume();
    this.last = performance.now();
    this.handle = requestAnimationFrame(this.tick);
  };

  dispose() {
    cancelAnimationFrame(this.handle);
    window.removeEventListener("resize", this.onResize);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.input.dispose();
    this.tweens.clear();
    this.audio.dispose();
    for (const space of this.spaces.values()) space.dispose();
    this.stage.dispose();
  }
}

const right = new Vector3();
const up = new Vector3();
const before = new Vector3();

const opposite = (space: Space, { key }: Portal) =>
  space.portals.find((portal) => portal.key === key);

/** Pixels scrolled to rail position, 0..1. */
const shareOf = ({ scrollLength }: Space, at: number) => scrollLength && at / scrollLength;

const closest = (views: readonly number[], at: number) =>
  views.reduce(
    (best, view) => (Math.abs(view - at) < Math.abs(best - at) ? view : best),
    views[0] ?? at,
  );
