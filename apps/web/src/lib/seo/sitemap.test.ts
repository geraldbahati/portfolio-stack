import { describe, expect, it } from "vitest";
import { renderSitemap, type SitemapProject } from "./sitemap";

const projects: SitemapProject[] = [
  {
    id: "webline-store",
    title: "Webline Store",
    poster: "https://media.geraldbahati.dev/webline/poster.webp?width=1200&quality=75",
    updatedAt: "2026-08-01T09:00:00.000Z",
  },
  {
    id: "teamflow",
    title: "TeamFlow",
    poster: null,
    updatedAt: "2026-08-14T12:30:00.000Z",
  },
];

describe("renderSitemap", () => {
  const xml = renderSitemap(projects);

  it("lists every indexable page and every project", () => {
    for (const loc of [
      "https://www.geraldbahati.dev/",
      "https://www.geraldbahati.dev/projects",
      "https://www.geraldbahati.dev/contact",
      "https://www.geraldbahati.dev/projects/webline-store",
      "https://www.geraldbahati.dev/projects/teamflow",
    ]) {
      expect(xml).toContain(`<loc>${loc}</loc>`);
    }
    expect(xml.match(/<url>/g)).toHaveLength(5);
  });

  it("lists only the case studies beside the 3D site, which has pages for the rest", () => {
    const beside = renderSitemap(projects, "https://og.geraldbahati.dev");
    const locations = [...beside.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, loc]) => loc);
    expect(locations).toEqual([
      "https://og.geraldbahati.dev/projects/webline-store",
      "https://og.geraldbahati.dev/projects/teamflow",
    ]);
  });

  it("dates a project from its own row", () => {
    expect(xml).toContain("<lastmod>2026-08-14T12:30:00.000Z</lastmod>");
  });

  it("dates the list pages from the newest project on them", () => {
    const home = xml.slice(xml.indexOf("<url>"), xml.indexOf("</url>"));
    expect(home).toContain("<loc>https://www.geraldbahati.dev/</loc>");
    expect(home).toContain("<lastmod>2026-08-14T12:30:00.000Z</lastmod>");
  });

  it("omits lastmod rather than inventing one when no project carries a date", () => {
    const undated = renderSitemap([{ id: "teamflow", title: "TeamFlow", poster: null }]);
    expect(undated).not.toContain("<lastmod>");
  });

  it("escapes the ampersands in a transformed poster URL", () => {
    expect(xml).toContain("poster.webp?width=1200&amp;quality=75");
    // Search Console rejects the whole document for a bare `&`.
    expect(xml).not.toMatch(/&(?!amp;|lt;|gt;|apos;|quot;)/);
    expect(xml).toContain("<image:title>Webline Store</image:title>");
  });
});
