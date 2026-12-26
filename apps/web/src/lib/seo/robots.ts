import { PRIVATE_PATH_PREFIXES } from "../http/cache";
import { SITE_URL } from "./site";

/**
 * Named one by one despite the wildcard, so that a later rule for everybody cannot shut them out.
 */
export const AI_AGENTS = [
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
] as const;

export function renderRobotsTxt(origin: string = SITE_URL): string {
  const disallow = PRIVATE_PATH_PREFIXES.map((prefix) => `Disallow: ${prefix}`).join("\n");
  const group = (userAgent: string) => `User-agent: ${userAgent}\nAllow: /\n${disallow}`;

  return `# ${origin}/robots.txt

${group("*")}

# AI answer engines and training crawlers — allowed on purpose. See /llms.txt.
${AI_AGENTS.map(group).join("\n\n")}

Sitemap: ${origin}/sitemap.xml
Host: ${new URL(origin).host}
`;
}
