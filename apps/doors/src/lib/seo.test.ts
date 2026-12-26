import { describe, expect, it } from "vitest";

import type { Content, Project } from "./content";
import { projectPath, ROOMS, roomAt, roomInfo } from "./rooms";
import { graphFor, metaFor, type Page, toScript } from "./seo";

const ORIGIN = "https://example.com";
const SLUGS = [
  "webline-technologies",
  "webline-store",
  "therapy-in-kenya",
  "webline-dashboard",
  "modern-dashboard",
  "teamflow",
];

const project = (slug: string): Project => ({
  slug,
  path: projectPath(slug),
  caseStudy: null,
  title: slug.replaceAll("-", " "),
  tagline: "What it is for",
  description: "It does a lot of things, and it does all of them well. ".repeat(12),
  features: [],
  services: [],
  year: "2026",
  client: "",
  tags: ["Storefront"],
  live: null,
  updatedAt: "2026-07-31T11:43:16.791Z",
  film: { poster: "/stills/0123456789abcdef0123456789abcdef-2.jpg", stream: "", start: 2 },
});

const cinema = roomInfo("cinema");
const projects = [...SLUGS, "something-new"].map(project);
const pages: Page[] = [
  ...ROOMS.map((room) => ({ room })),
  ...projects.map((each) => ({ room: cinema, project: each })),
];
const content: Content = { projects, contacts: [] };

describe("search results", () => {
  it.each(pages.map((page) => [page.project?.slug ?? page.room.name, page] as const))(
    "have room for the title and the description of %s",
    (_, page) => {
      const { description, title } = metaFor(page, ORIGIN);
      expect(title.length).toBeLessThanOrEqual(60);
      expect(description.length).toBeGreaterThanOrEqual(110);
      expect(description.length).toBeLessThanOrEqual(160);
    },
  );

  it("never see two pages under one title, except the hallway behind the front door", () => {
    const metas = pages.map((page) => metaFor(page, ORIGIN));
    expect(new Set(metas.map(({ title }) => title)).size).toBe(pages.length);
    expect(new Set(metas.map(({ canonical }) => canonical)).size).toBe(pages.length - 1);
  });
});

describe("structured data", () => {
  it.each(pages.map((page) => [page.project?.slug ?? page.room.name, page] as const))(
    "of %s mentions nobody and nothing that it does not describe",
    (_, page) => {
      const text = JSON.stringify(graphFor(page, content, ORIGIN));
      const nodes = [...text.matchAll(/\{"@id":"([^"]+)"\}/g)].map(([, id]) => id);
      const described = [...text.matchAll(/"@type":"\w+","@id":"([^"]+)"/g)].map(([, id]) => id);
      expect(nodes.length).toBeGreaterThan(0);
      expect(described).toEqual(expect.arrayContaining(nodes));
      expect(new Set(described).size).toBe(described.length);
    },
  );

  it("cannot end the script that it stands in", () => {
    expect(toScript({ title: "</script><b>" })).not.toContain("<");
  });
});

describe("addresses", () => {
  it("lead to a room, and those of the projects to the cinema", () => {
    expect(roomAt("/")?.id).toBe("threshold");
    expect(roomAt("/contact")?.id).toBe("street");
    expect(roomAt("/projects/teamflow")?.id).toBe("cinema");
    expect(roomAt("/projector")).toBeUndefined();
    expect(roomAt("/contact/teamflow")).toBeUndefined();
  });
});
