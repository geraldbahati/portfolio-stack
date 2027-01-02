import type { Object3D, Ray, Scene, Vector2, Vector3 } from "three";

import type { DoorsAudio } from "../audio";
import type { FindId } from "../lib/finds";
import type { SpaceLight } from "./ink-material";
import type { Portal } from "./portal";
import type { Pose } from "./rail";
import type { Tweens } from "./tween";

export type SpaceId = "threshold" | "hallway" | "cinema" | "port" | "street";

export type RoomId = Exclude<SpaceId, "threshold" | "hallway">;

/** Colour of interface lines that stays visible on top of the drawing. */
export type Ink = "dark" | "light";

type CursorKind = "door" | "visit" | "press";

export interface Frame {
  /** Seconds since the last frame, capped so a background tab cannot cause a jump. */
  dt: number;
  time: number;
  /** Damped scroll position along the rail, 0..1. */
  progress: number;
  /** Rail position of the current view, or of the one ahead. */
  goal: number;
  /** Signed scroll speed, roughly -1..1. */
  velocity: number;
  /** Size of the view in CSS pixels. */
  width: number;
  height: number;
  /** Smoothed pointer in normalised device coordinates. */
  pointer: Vector2;
  ray: Ray;
  /** 0 while seen through a doorway, 1 once the visitor is inside. */
  presence: number;
}

export interface Hotspot {
  object: Object3D;
  cursor?: CursorKind;
  /** Name for screen readers. Doors have theirs in the map. */
  label?: string;
  /** Target of a real link on top of the hotspot. `onClick` runs in addition. */
  href?: string;
  onClick?: () => void;
  onHover?: (hovered: boolean) => void;
  enabled?: () => boolean;
}

export interface Link {
  label: string;
  href: string;
}

/** Title and address of something with its own URL. */
export interface PageInfo {
  path: string;
  title: string;
}

export interface Caption {
  note?: string;
  title: string;
  /** Shown below the title while the label is folded. */
  brief?: string;
  text?: string;
  tags?: readonly string[];
  groups?: readonly { name: string; tags: readonly string[] }[];
  links?: readonly Link[];
  place?: readonly [number, number];
  page?: PageInfo;
}

export interface Space {
  id: SpaceId;
  scene: Scene;
  light: SpaceLight;
  portals: Portal[];
  hotspots: Hotspot[];
  /** Length of the rail in pixels of scrolling, 0 in a room with a single view. */
  scrollLength: number;
  /** Rail positions to stop at, in order. An end that is not listed leads out. */
  views: readonly number[];
  /** Speed between two views, in px/s. */
  pace?: number;
  /** The way out is worth seeing, so it takes a firm push and cannot be rushed. */
  scenic?: boolean;
  /** Blocks scrolling on, for example until the bus has arrived. */
  readonly holds?: boolean;
  /** Strength of the pointer sway, 1 by default. Lower through a long lens. */
  readonly sway?: number;
  /** Volume of the music as a share of the usual one, 1 by default. */
  readonly music?: number;
  /** Label for a rail position. Returns the same object as long as nothing changes. */
  caption?: (progress: number) => Caption | null;
  /** Switches exhibits in place. By default the views are the exhibits. */
  turn?: (direction: 1 | -1) => void;
  /** Index of the view in the URL, or -1. */
  readonly addressed?: number;
  /** Closes the label. Also called for clicks on empty space. */
  close?: () => void;
  /** What to do here, shown while there is no label. */
  hint?: (progress: number) => string | null;
  pose: (progress: number, out: Pose, frame: Frame) => void;
  update: (frame: Frame) => void;
  /**
   * Animates the door and `portal.open`. Only the hallway side of a door has one. Returns nothing
   * when there is nothing to wait for.
   */
  swing?: (portal: Portal, open: boolean) => Promise<void> | undefined;
  onEnter?: () => void;
  onLeave?: () => void;
  dispose: () => void;
}

export interface Film {
  page: PageInfo;
  title: string;
  /** What the project does for its users, in one line. */
  tagline: string;
  year: string;
  client: string;
  tags: string[];
  poster: string;
  stream: string;
  /** Time of the poster in seconds. Playback starts there. */
  start: number;
  live: string | null;
}

export interface ContactLink extends Link {
  id: string;
  handle: string;
}

export interface SpaceContext {
  audio: DoorsAudio;
  tweens: Tweens;
  films: Promise<Film[]>;
  contacts: Promise<ContactLink[]>;
  reducedMotion: boolean;
  /** Touch devices have no hover. */
  touch: boolean;
  /** Easter eggs found so far. */
  found: ReadonlySet<FindId>;
  find: (id: FindId) => void;
  /**
   * Shows a comic-style word at a point in the current space. Call `find` first, because the word
   * keeps clear of its notice.
   */
  burst: (word: string, at: Vector3) => void;
  /** 0 on phones and weak GPUs, 1 everywhere else. Scale particle counts with it. */
  detail: number;
  /** Opens a link the way a click on it would. */
  open: (href: string) => void;
  visit: (view: number) => void;
  /** Walks to a space, by default through the first doorway that leads there. */
  travel: (to: SpaceId, through?: Portal) => void;
  isReady: (space: SpaceId) => boolean;
}

export type SpaceFactory = (context: SpaceContext) => Promise<Space>;
