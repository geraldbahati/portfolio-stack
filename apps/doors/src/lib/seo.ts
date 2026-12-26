import { CONTACT_EMAIL } from "@portfolio-stack/api/contact/constants";

import type { SpaceId } from "../engine/types";
import type { Content, Project } from "./content";
import { JOBS, STACK } from "./experience";
import { canonicalPath, pathTo, type RoomInfo, roomInfo, SITE_NAME } from "./rooms";
import { cardPath } from "./stream";

export const LOCALE = "en_KE";
export const TWITTER = "@gerald_baha";
export const INTRODUCTION =
  "Full-stack software engineer in Nairobi, Kenya. Open to remote and hybrid work.";
export const OFFER =
  "I build online shops, dashboards and booking platforms from end to end: interfaces in React, Next.js and Vue.js, services in Java, Go and TypeScript, and payments with M-Pesa and Stripe. They run on Cloudflare and AWS.";

/** Contacts that say who somebody is, and are not only a way to write to them. */
const PROFILES = ["linkedin", "github", "x", "instagram"];

const [JOB] = JOBS;
const DEGREE = JOBS.find(({ degree }) => degree);

/** Characters of a description that a search result has room for. */
const ROOM = 160;

/** What a search result says about each room. */
const SUMMARIES: Record<SpaceId, string> = {
  threshold:
    "Full-stack software engineer in Nairobi, Kenya. I build e-commerce with M-Pesa payments, dashboards and real-time systems. Come in and look around.",
  hallway:
    "A hallway with three painted doors. They lead to my projects, to my experience and tech stack, and to every way to reach me.",
  cinema:
    "Online shops, dashboards and booking platforms that I have designed and built, with M-Pesa payments and real-time data. Each has a film and a live site.",
  port: `${JOB?.role} at ${JOB?.employer}, and before that on a commerce platform with M-Pesa payments. Every job, and the tech stack behind it.`,
  street:
    "Email, LinkedIn, GitHub, WhatsApp, X and Instagram: every way to reach me about a job or a project, all of them on the side of a Nairobi matatu.",
};

/** What people look for when a project is what they need. New ones do with what the dashboard says. */
const SEARCHES: Partial<Record<string, { topic: string; summary: string }>> = {
  "webline-technologies": {
    topic: "Corporate Website",
    summary:
      "How I built Webline Technologies' corporate website: a scroll-driven service narrative and multi-zone architecture connecting the site to its storefront.",
  },
  "webline-store": {
    topic: "Cloudflare E-Commerce",
    summary:
      "How I built Webline Store on Cloudflare Workers, with partial prerendering, cache invalidation, product variants, and AI-assisted recommendations.",
  },
  "therapy-in-kenya": {
    topic: "M-Pesa Booking Platform",
    summary:
      "A counselling booking platform for Nairobi: guest appointments, M-Pesa payments, SMS reminders, and a real-time dashboard on Cloudflare Workers.",
  },
  "webline-dashboard": {
    topic: "E-Commerce Admin",
    summary:
      "Inside Webline Dashboard: an e-commerce admin panel with real-time analytics, order lifecycle tracking, and a resilient API gateway.",
  },
  "modern-dashboard": {
    topic: "AI & Generative UI",
    summary:
      "How Modern Dashboard turns natural-language queries into interactive React components, with streaming AI responses and analytics built on Next.js and Hono.",
  },
  teamflow: {
    topic: "Real-Time Team Collaboration",
    summary:
      "Inside TeamFlow: real-time messaging, threaded conversations, workspace isolation, and AI summaries built with Next.js, Go, Redis, and PostgreSQL.",
  },
};

/** A room, or one of the projects in it. */
export interface Page {
  room: RoomInfo;
  project?: Project;
}

/** As many words as there is room for. */
const clip = (text: string) =>
  text.length <= ROOM ? text : `${text.slice(0, text.lastIndexOf(" ", ROOM - 1))}…`;

function wordsFor({ project, room }: Page) {
  if (!project) return { title: room.title, description: SUMMARIES[room.id] };
  const { description, slug, tagline, tags, title } = project;
  const { topic = tags[0], summary = clip(description || tagline) } = SEARCHES[slug] ?? {};
  return {
    title: `${[title, topic].filter(Boolean).join(": ")} | ${SITE_NAME}`,
    description: summary,
  };
}

/** What is shown when somebody shares a page. The front door shares the hallway behind it. */
function pictureFor({ project, room }: Page) {
  if (project?.film) {
    const { poster } = project.film;
    return { path: cardPath(poster), alt: `A frame of the film about ${project.title}` };
  }
  return canonicalPath(room) === "/"
    ? { path: "/og.jpg", alt: roomInfo("hallway").description }
    : { path: `/og${pathTo(room)}.jpg`, alt: room.description };
}

export function metaFor(page: Page, origin: string) {
  const { alt, path } = pictureFor(page);
  return {
    ...wordsFor(page),
    canonical: new URL(page.project?.path ?? canonicalPath(page.room), origin).href,
    image: { url: new URL(path, origin).href, alt },
  };
}

type Node = Record<string, unknown>;

/** Scripts end at the first closing tag, whatever is written around it. */
export const toScript = (value: unknown) => JSON.stringify(value).replaceAll("<", "\\u003c");

/** Says who this is about, and what is on the page, in the vocabulary of schema.org. */
export function graphFor(page: Page, { contacts, projects }: Content, origin: string) {
  const { project, room } = page;
  const { canonical, description, image, title } = metaFor(page, origin);
  const home = new URL("/", origin).href;
  const person = { "@id": `${home}#gerald-bahati` };
  const site = { "@id": `${home}#website` };
  const work = (about: Project): Node => {
    const {
      canonical: url,
      description: summary,
      image: still,
    } = metaFor({ room, project: about }, origin);
    return {
      "@type": "CreativeWork",
      "@id": `${url}#work`,
      name: about.title,
      headline: about.tagline,
      description: summary,
      url,
      image: still.url,
      dateCreated: about.year,
      dateModified: about.updatedAt,
      keywords: [...about.tags, ...about.services].join(", "),
      creator: person,
      ...(about.live && { sameAs: about.live }),
      ...(about.caseStudy && { subjectOf: { "@type": "WebPage", url: about.caseStudy } }),
    };
  };
  const trail = [
    { name: "Home", item: home },
    { name: room.name, item: new URL(canonicalPath(room), origin).href },
    ...(project ? [{ name: project.title, item: canonical }] : []),
  ];
  const about: Node = {
    "@type": "ProfilePage",
    "@id": `${canonical}#page`,
    url: canonical,
    name: title,
    description,
    inLanguage: "en",
    isPartOf: site,
    about: person,
    mainEntity: person,
    primaryImageOfPage: { "@type": "ImageObject", url: image.url, caption: image.alt },
  };
  if (project) Object.assign(about, { "@type": "WebPage", mainEntity: work(project) });
  else if (room.id === "street") about["@type"] = "ContactPage";
  else if (room.id === "cinema") {
    const items = projects.map((each, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: work(each),
    }));
    about["@type"] = "CollectionPage";
    about.mainEntity = {
      "@type": "ItemList",
      numberOfItems: items.length,
      itemListElement: items,
    };
  }
  if (canonical !== home) {
    about.breadcrumb = {
      "@type": "BreadcrumbList",
      itemListElement: trail.map((step, index) => ({
        "@type": "ListItem",
        position: index + 1,
        ...step,
      })),
    };
  }
  const nodes: Node[] = [
    {
      "@type": "WebSite",
      ...site,
      url: home,
      name: SITE_NAME,
      alternateName: `${SITE_NAME} Portfolio`,
      inLanguage: "en",
      about: person,
      publisher: person,
    },
    {
      "@type": "Person",
      ...person,
      name: SITE_NAME,
      url: home,
      image: new URL("/gerald-bahati.jpg", origin).href,
      jobTitle: "Full-stack software engineer",
      description: `${INTRODUCTION} ${OFFER}`,
      email: CONTACT_EMAIL,
      knowsLanguage: ["en", "sw"],
      worksFor: { "@type": "Organization", name: JOB?.employer },
      alumniOf: { "@type": "CollegeOrUniversity", name: DEGREE?.employer },
      address: { "@type": "PostalAddress", addressLocality: "Nairobi", addressCountry: "KE" },
      knowsAbout: STACK.flatMap(({ tags }) => tags),
      sameAs: contacts.filter(({ id }) => PROFILES.includes(id)).map(({ href }) => href),
    },
    about,
  ];
  return { "@context": "https://schema.org", "@graph": nodes };
}
