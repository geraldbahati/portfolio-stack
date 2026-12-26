import type { APIRoute } from "astro";

import { loadContent, type Project } from "../lib/content";
import { canonicalPath, ROOMS } from "../lib/rooms";
import { metaFor, type Page } from "../lib/seo";

/** When the words that stand in the code last changed. Goes up whenever they do. */
const REWRITTEN = "2026-12-25";

const inXml = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

export const GET: APIRoute = async (context) => {
  const { projects } = await loadContent(context);
  // Without its projects the list would tell search engines to forget them.
  if (projects.length === 0) return new Response(null, { status: 503 });

  const entry = (page: Page, shown: Project[] = []) => {
    const { canonical, image } = metaFor(page, context.url.origin);
    const changed = [REWRITTEN, ...shown.map(({ updatedAt }) => updatedAt)].sort().at(-1);
    const picture = `<image:image><image:loc>${inXml(image.url)}</image:loc></image:image>`;
    return `<url><loc>${inXml(canonical)}</loc><lastmod>${changed}</lastmod>${picture}</url>`;
  };
  const pages = ROOMS.filter(({ id }) => id !== "hallway").flatMap((room) => {
    const lists = room.id === "cinema";
    return [
      entry({ room }, lists || canonicalPath(room) === "/" ? projects : []),
      ...(lists ? projects.map((project) => entry({ room, project }, [project])) : []),
    ];
  });
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${pages.join("\n")}
</urlset>
`,
    { headers: { "Content-Type": "application/xml" } },
  );
};
