import type { APIRoute } from "astro";

/** Named one by one, so that a rule for everybody else can never shut them out by accident. */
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
