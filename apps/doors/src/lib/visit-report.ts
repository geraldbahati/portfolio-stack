import { pathTo, ROOMS } from "./rooms";

/** `left_early` is before the front door could be opened. The ones after it fell back to text. */
const OUTCOMES = [
  "opened",
  "left_early",
  "no_webgl",
  "graphics_lost",
  "failed",
  "no_script",
] as const;

export type Outcome = (typeof OUTCOMES)[number];

/** Anonymous summary of a visit. */
export interface VisitReport {
  /** Follow-up of an earlier report. Only contains what is new. */
  continued?: boolean;
  outcome?: Outcome;
  /** Milliseconds until the front door could be opened. */
  opened_ms?: number;
  fps?: number;
  /** Share of the full resolution at that frame rate. */
  sharpness?: number;
  touch?: boolean;
  rooms?: string[];
  /** Contacts and projects that were opened, such as `contact:linkedin`. */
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

/** The endpoint is public, so only accept reports this site could have sent. */
export function readVisit(input: unknown): VisitReport | null {
  if (typeof input !== "object" || input === null) return null;
  const known = Object.entries(input).every(
    ([field, value]) => Object.hasOwn(FIELDS, field) && FIELDS[field as keyof VisitReport](value),
  );
  if (!known) return null;
  const visit: VisitReport = input;
  return visit.outcome || visit.continued ? visit : null;
}
