export function siteHost(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

/**
 * The accessible name contains the visible text, so that speech input can act on it (WCAG 2.5.3).
 */
export function liveJumpLabel(host: string | null, title: string): string {
  return host ? `Visit ${host}, the live ${title} site` : `Visit the live ${title} site`;
}
