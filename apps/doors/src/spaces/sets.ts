import bug from "../assets/bug.model.gz?url";
import cinema from "../assets/cinema.model.gz?url";
import cinemaLight from "../assets/cinema.webp?url";
import hallway from "../assets/hallway.model.gz?url";
import hallwayLight from "../assets/hallway.webp?url";
import port from "../assets/port.model.gz?url";
import portLight from "../assets/port.webp?url";
import street from "../assets/street.model.gz?url";
import streetLight from "../assets/street.webp?url";
import door from "../assets/threshold.model.gz?url";
import doorLight from "../assets/threshold.webp?url";
import type { SpaceId } from "../engine/types";

/** What has been built in Blender, and the light that was baked for it. */
export const SETS = {
  door: { model: door, atlas: doorLight },
  hallway: { model: hallway, atlas: hallwayLight },
  bug: { model: bug },
  cinema: { model: cinema, atlas: cinemaLight },
  port: { model: port, atlas: portLight },
  street: { model: street, atlas: streetLight },
} as const;

const files = (...sets: { model: string; atlas?: string }[]) =>
  sets.flatMap((set) => Object.values(set));

/** What has to be downloaded before a space can be built. */
export const FILES: Record<SpaceId, readonly string[]> = {
  threshold: files(SETS.door),
  hallway: files(SETS.door, SETS.hallway, SETS.bug),
  cinema: files(SETS.cinema),
  port: files(SETS.port),
  street: files(SETS.door, SETS.street),
};
