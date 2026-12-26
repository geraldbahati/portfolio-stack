import { pathTo, ROOMS } from "./rooms";

/** `left_early` is before the front door could be opened. All after it left visitors with the words. */
const OUTCOMES = [
  "opened",
  "left_early",
  "no_webgl",
  "graphics_lost",
  "failed",
  "no_script",
] as const;

export type Outcome = (typeof OUTCOMES)[number];

/** What a visit was like. Nothing in it says whose visit it was. */
export interface VisitReport {
  /** The visitor has come back to a page that has reported already. Everything in here is news. */
  continued?: boolean;
  outcome?: Outcome;
  /** Milliseconds until the front door could be opened. */
  opened_ms?: number;
  fps?: number;
  /** The share of the full resolution that the device could draw at that pace. */
  sharpness?: number;
  touch?: boolean;
  /** Addresses of the rooms they went into. */
  rooms?: string[];
  /** Contacts and projects whose links they followed, such as `contact:linkedin`. */
  links?: string[];
}

const MOST_LINKS = 40;
const LINK = /^(?:contact|project):[a-z0-9-]{1,60}$/;

const flag = (value: unknown) => typeof value === "boolean";
const upTo = (most: number) => (value: unknown) =>
  typeof value === "number" && value >= 0 && value <= most;
const list = (most: number, known: (word: string) => boolean) => (value: unknown) =>
  Array.isArray(value) &&
  value.length <= most &&
  value.every((word) => typeof word === "string" && known(word));

const FIELDS: Record<keyof VisitReport, (value: unknown) => boolean> = {
  continued: flag,
  outcome: (value) => OUTCOMES.some((outcome) => outcome === value),
  opened_ms: upTo(600_000),
  fps: upTo(500),
  sharpness: upTo(1),
  touch: flag,
  rooms: list(ROOMS.length, (path) => ROOMS.some((room) => pathTo(room) === path)),
  links: list(MOST_LINKS, (link) => LINK.test(link)),
};

/** Anybody can send anything here. Only what this site could have written is a report. */
export function readVisit(input: unknown): VisitReport | null {
  if (typeof input !== "object" || input === null) return null;
  const known = Object.entries(input).every(
    ([field, value]) => Object.hasOwn(FIELDS, field) && FIELDS[field as keyof VisitReport](value),
  );
  if (!known) return null;
  const visit: VisitReport = input;
  // Every report begins a visit or goes on with one.
  return visit.outcome || visit.continued ? visit : null;
}
