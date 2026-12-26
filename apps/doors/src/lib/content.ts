import { PUBLIC_CLASSIC_URL, PUBLIC_SERVER_URL } from "astro:env/server";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { CONTACT_EMAIL } from "@portfolio-stack/api/contact/constants";
import type { AppRouterClient } from "@portfolio-stack/api/routers/index";
import type { PublishedProject } from "@portfolio-stack/api/schemas/published-project";
import {
  DEFAULT_PUBLIC_SITE_SETTINGS,
  type PublicSiteSettings,
  socialLinksFromSettings,
} from "@portfolio-stack/api/site-settings";
import type { APIContext } from "astro";

import type { ContactLink, Film } from "../engine/types";
import { remember } from "./edge";
import { handleOf } from "./handle";
import { projectPath } from "./rooms";
import { stillPath } from "./stream";

const FETCH_MS = 3000;
/** Goes up whenever `Content` changes its shape, because kept answers outlive a deployment. */
const VERSION = 2;

/** Seconds into each film with something worth looking at. The first frames are often blank. */
const STILLS: Record<string, number> = {
  "therapy-in-kenya": 6,
  "modern-dashboard": 12,
};

const api: AppRouterClient = createORPCClient(
  new RPCLink({ url: `${PUBLIC_SERVER_URL.replace(/\/$/, "")}/rpc` }),
);

/** Contacts, most useful to somebody who wants to work together first. */
const ORDER = ["email", "linkedin", "github", "whatsapp", "x", "instagram"];

type Reel = Pick<Film, "poster" | "stream" | "start">;

export interface Project extends Omit<Film, "page" | keyof Reel> {
  slug: string;
  /** The address of the page about it. */
  path: string;
  /** Where the first site tells how it was built. */
  caseStudy: string | null;
  /** What it is, in a paragraph. */
  description: string;
  features: string[];
  /** What there was to do for it. */
  services: string[];
  /** When its description was last changed, as an ISO date. */
  updatedAt: string;
  /** Not every project has a film. */
  film: Reel | null;
}

export interface Content {
  projects: Project[];
  contacts: ContactLink[];
}

function filmOf({ id, poster, src, type }: PublishedProject): Reel | null {
  const start = STILLS[id] ?? 2;
  const still = type === "video" && poster ? stillPath(poster, start) : null;
  return still ? { poster: still, stream: src, start } : null;
}

async function toProject(project: PublishedProject, signal: AbortSignal): Promise<Project> {
  const slug = project.id;
  const path = projectPath(slug);
  const details = (await api.projects.getBySlug({ slug }, { signal }))?.details;
  return {
    slug,
    path,
    caseStudy: PUBLIC_CLASSIC_URL ? new URL(path, PUBLIC_CLASSIC_URL).href : null,
    title: project.title,
    tagline: details?.tagline ?? "",
    description: project.description ?? "",
    features: details?.features ?? [],
    services: details?.services ?? [],
    year: String(details?.year ?? ""),
    client: details?.client ?? "",
    tags: project.badges?.map(({ text }) => text) ?? [],
    live: project.url,
    updatedAt: project.updatedAt ?? "",
    film: filmOf(project),
  };
}

function toContacts(settings: PublicSiteSettings): ContactLink[] {
  const links = [
    { id: "email", label: "Email", href: `mailto:${CONTACT_EMAIL}` },
    ...socialLinksFromSettings(settings),
  ];
  return links
    .map((link) => ({ ...link, handle: handleOf(link.href) }))
    .sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
}

async function askApi(): Promise<Content> {
  const signal = AbortSignal.timeout(FETCH_MS);
  const [projects, settings] = await Promise.all([
    api.projects.listPublished(undefined, { signal }),
    api.settings.getPublic(undefined, { signal }),
  ]);
  return {
    projects: await Promise.all(projects.map((project) => toProject(project, signal))),
    contacts: toContacts(settings),
  };
}

/** Published work and contact links. The site still opens when the API is unreachable. */
export async function loadContent({
  locals,
  url,
}: Pick<APIContext, "locals" | "url">): Promise<Content> {
  const failed = (error: unknown, level: "error" | "warning") =>
    locals.telemetry.captureException(error, {
      operation: "doors.content",
      fingerprint: "doors.content",
      level,
    });
  try {
    return await remember(new URL(`/content/${VERSION}`, url), askApi, {
      later: (task) => locals.cfContext?.waitUntil(task),
      failed: (error) => failed(error, "warning"),
    });
  } catch (error) {
    failed(error, "error");
    return { projects: [], contacts: toContacts(DEFAULT_PUBLIC_SITE_SETTINGS) };
  }
}
