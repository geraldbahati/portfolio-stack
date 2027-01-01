import type { APIRoute } from "astro";

/** Listed by name, so a later rule for everybody else cannot block them. */
const CRAWLERS = [
  "*",
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
  "Amazonbot",
  "Meta-ExternalAgent",
];

export const GET: APIRoute = ({ url }) =>
  new Response(
    [
      ...CRAWLERS.map((name) => `User-agent: ${name}`),
      "Allow: /",
      "",
      `Sitemap: ${new URL("/sitemap.xml", url)}`,
      "",
    ].join("\n"),
  );
