import type { Ink, SpaceId } from "../engine/types";

export const SITE_NAME = "Gerald Bahati";

export interface RoomInfo {
  id: SpaceId;
  slug: string;
  name: string;
  title: string;
  /** What a visitor who cannot see the scene should know about it. */
  description: string;
  accent: string;
  ink: Ink;
}

export const ROOMS: readonly RoomInfo[] = [
  {
    id: "threshold",
    slug: "",
    name: "Front door",
    title: "Gerald Bahati, full-stack software engineer in Nairobi",
    description:
      "A door stands alone on blank paper, with Gerald Bahati's name on both sides of it. The plate on the door reads Portfolio.",
    accent: "#e0a83e",
    ink: "dark",
  },
  {
    id: "hallway",
    slug: "doors",
    name: "The doors",
    title: "The doors | Gerald Bahati, full-stack software engineer",
    description:
      "A hallway drawn in ink, with painted doors. On its sides are the ones to the projects and to the experience, and at its end is the one to the contacts.",
    accent: "#2a2438",
    ink: "dark",
  },
  {
    id: "cinema",
    slug: "projects",
    name: "Projects",
    title: "Projects: E-Commerce, M-Pesa, Real-Time | Gerald Bahati",
    description:
      "The wreck of a cinema races through open sky. An astronaut sits in the red seats, watching the projects Gerald has built.",
    accent: "#3fb4dc",
    ink: "dark",
  },
  {
    id: "port",
    slug: "experience",
    name: "Experience",
    title: "Experience in Java, Go, React, Cloudflare | Gerald Bahati",
    description:
      "Containers stand on top of each other on a quay in Mombasa. Each of them is one of Gerald's jobs, and rolls its shutter up to show it.",
    accent: "#ff8a2b",
    ink: "dark",
  },
  {
    id: "street",
    slug: "contact",
    name: "Contact",
    title: "Contact Gerald Bahati, software engineer in Nairobi",
    description:
      "A nganya, one of Nairobi's painted matatu buses, races down a street at sunset and stops. Every way to reach Gerald is painted on it. The street leads back to the front door.",
    accent: "#ff4f8b",
    ink: "light",
  },
];

export const DOORS = ROOMS.filter(({ id }) => id !== "threshold" && id !== "hallway");

export const roomInfo = (id: SpaceId) => ROOMS.find((room) => room.id === id) as RoomInfo;

export const pathTo = ({ slug }: RoomInfo) => `/${slug}`;

/** The address to pass on. The hallway has nothing to say, so whoever gets it starts at the front. */
export const canonicalPath = (room: RoomInfo) => (room.id === "hallway" ? "/" : pathTo(room));

export const projectPath = (slug: string) => `${pathTo(roomInfo("cinema"))}/${slug}`;

export const roomAt = (path: string) =>
  path.startsWith(projectPath(""))
    ? roomInfo("cinema")
    : ROOMS.find((room) => pathTo(room) === path);
