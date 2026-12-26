import type { APIRoute } from "astro";

import { loadContent, type Project } from "../lib/content";
import { JOBS, STACK } from "../lib/experience";
import { canonicalPath, DOORS, SITE_NAME } from "../lib/rooms";
import { INTRODUCTION, metaFor, OFFER, type Page } from "../lib/seo";

/** The whole site in plain words, for language models that would rather not walk through doors. */
export const GET: APIRoute = async (context) => {
  const { contacts, projects } = await loadContent(context);
  const link = (name: string, page: Page) => {
    const { canonical, description } = metaFor(page, context.url.origin);
    return `- [${name}](${canonical}): ${description}`;
  };
  const cinema = DOORS.find(({ id }) => id === "cinema") as Page["room"];
  const work = (project: Project) => {
    const { caseStudy, title } = project;
    const summary = link(title, { room: cinema, project });
    return caseStudy ? `${summary} [Case study](${caseStudy})` : summary;
  };
  const chapters = [
    `# ${SITE_NAME}`,
    `> ${INTRODUCTION}`,
    OFFER,
    "## Projects",
    projects.map(work).join("\n"),
    "## Experience",
    JOBS.map(({ employer, role, text, years }) => `- ${role}, ${employer}, ${years}: ${text}`).join(
      "\n",
    ),
    "## Tech stack",
    STACK.map(({ name, tags }) => `- ${name}: ${tags.join(", ")}`).join("\n"),
    "## Contact",
    contacts.map(({ handle, href, label }) => `- [${label}](${href}): ${handle}`).join("\n"),
    "## Pages",
    DOORS.filter((room) => canonicalPath(room) !== "/")
      .map((room) => link(room.name, { room }))
      .join("\n"),
  ];
  return new Response(`${chapters.join("\n\n")}\n`);
};
