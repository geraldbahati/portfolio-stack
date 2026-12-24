import type { Object3D, Ray, Scene, Vector2, Vector3 } from "three";

import type { DoorsAudio } from "../audio";
import type { FindId } from "../lib/finds";
import type { SpaceLight } from "./ink-material";
import type { Portal } from "./portal";
import type { Pose } from "./rail";
import type { Tweens } from "./tween";

export type SpaceId = "threshold" | "hallway" | "cinema" | "port" | "street";

export type RoomId = Exclude<SpaceId, "threshold" | "hallway">;

/** Whether lines over the drawing have to be dark or light to be seen. */
export type Ink = "dark" | "light";

type CursorKind = "door" | "visit" | "press";

export interface Frame {
  /** Seconds since the last frame, capped so a background tab cannot cause a jump. */
  dt: number;
  time: number;
  /** Damped scroll position along the rail, 0..1. */
  progress: number;
  /** The view on the rail that the visitor is at, or is heading for. */
  goal: number;
  /** Signed scroll speed, roughly -1..1. */
  velocity: number;
  /** Size of the view in CSS pixels. */
  width: number;
  height: number;
  /** Smoothed pointer in normalised device coordinates. */
  pointer: Vector2;
  /** The pointer as a ray in this space. */
  ray: Ray;
  /** 0 while seen through a doorway, 1 once the visitor is inside. */
  presence: number;
}

export interface Hotspot {
  object: Object3D;
  cursor?: CursorKind;
  /** Spoken name for the matching screen-reader control. The doors have theirs in the map. */
  label?: string;
  /** Another page it leads to. A real link lies over it, and `onClick` only plays along. */
  href?: string;
  onClick?: () => void;
  onHover?: (hovered: boolean) => void;
  enabled?: () => boolean;
}

export interface Link {
  label: string;
  href: string;
}

/** What the address bar and the tab say about something that can be passed on by itself. */
export interface PageInfo {
  path: string;
  title: string;
}

/** What the label next to an exhibit says. */
export interface Caption {
  /** When, and for whom. */
  note?: string;
  title: string;
  /** What stands below the title while the rest is folded away. */
  brief?: string;
  text?: string;
  tags?: readonly string[];
  /** Named lists of tags. */
  groups?: readonly { name: string; tags: readonly string[] }[];
  links?: readonly Link[];
  /** Which exhibit this is, and of how many. */
  place?: readonly [number, number];
  /** The page about it, if it has one of its own. */
  page?: PageInfo;
}

export interface Space {
  id: SpaceId;
  scene: Scene;
  light: SpaceLight;
  portals: Portal[];
  hotspots: Hotspot[];
  /** Pixels of scrolling from one end of the rail to the other. None in a room that is one view. */
  scrollLength: number;
  /**
   * Rail positions with something to look at, in order. Visitors are carried from one to the next,
   * and out at an end that is not one of them.
   */
  views: readonly number[];
  /** Pixels per second at which they are carried. */
  pace?: number;
  /**
   * There is something to see on the way out. It takes as much of a push as a door, and nobody can
   * rush through it.
   */
  scenic?: boolean;
  /** Nobody can scroll on yet, because what they came for is still on its way. */
  readonly holds?: boolean;
  /** How far the view turns after the pointer, 1 by default. Less through a long lens. */
  readonly sway?: number;
  /** Share of its music that still reaches the visitor, 1 by default. */
  readonly music?: number;
  /**
   * What there is to say where the visitor is, or where they have asked to go. The same object for as
   * long as it says the same.
   */
  caption?: (progress: number) => Caption | null;
  /** Shows the next or the previous exhibit without going anywhere. By default they are the views. */
  turn?: (direction: 1 | -1) => void;
  /** Which of the views the address bar asks for, or -1. */
  readonly addressed?: number;
  /** Puts the label away. A click on nothing in particular does it too. */
  close?: () => void;
  /** What there is to do here, until the visitor has found out. Shown while there is no label. */
  hint?: (progress: number) => string | null;
  pose: (progress: number, out: Pose, frame: Frame) => void;
  update: (frame: Frame) => void;
  /**
   * Swings the doorway's leaf and drives `portal.open`. Only the hallway side of a door has one.
   * Returns nothing when there is nothing to wait for.
   */
  swing?: (portal: Portal, open: boolean) => Promise<void> | undefined;
  onEnter?: () => void;
  onLeave?: () => void;
  dispose: () => void;
}

export interface Film {
  page: PageInfo;
  title: string;
  /** One line about what it does for the people who use it. */
  tagline: string;
  year: string;
  client: string;
  tags: string[];
  poster: string;
  stream: string;
  /** Seconds into the film at which its poster was taken. It starts to move from there. */
  start: number;
  /** Where it runs, when it is public. */
  live: string | null;
}

export interface ContactLink extends Link {
  id: string;
  /** The account's name on that network. */
  handle: string;
}

export interface SpaceContext {
  audio: DoorsAudio;
  tweens: Tweens;
  films: Promise<Film[]>;
  contacts: Promise<ContactLink[]>;
  reducedMotion: boolean;
  /** The visitor taps instead of pointing, so nothing may depend on hovering. */
  touch: boolean;
  /** What has been found of the things that are not on the map. */
  found: ReadonlySet<FindId>;
  find: (id: FindId) => void;
  /**
   * Shouts a word from a point in the current space, as comics do. It keeps clear of the notice that
   * `find` puts up, so that has to come first.
   */
  burst: (word: string, at: Vector3) => void;
  /** 0 on phones and weak GPUs, 1 everywhere else. Scale particle counts with it. */
  detail: number;
  /** Opens a link the way a click on it would. */
  open: (href: string) => void;
  /** Carries the visitor to one of the views of the space they are in. */
  visit: (view: number) => void;
  /** Walks through a doorway to a space, by default through the nearest that leads there. */
  travel: (to: SpaceId, through?: Portal) => void;
  isReady: (space: SpaceId) => boolean;
}

export type SpaceFactory = (context: SpaceContext) => Promise<Space>;
