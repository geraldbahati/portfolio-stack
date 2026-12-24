import { SITE_URL } from "../seo/site";
import { isPrivatePath } from "./cache";

interface Hostnames {
  pages: string | undefined;
  dashboard: string | undefined;
}

const DASHBOARD_PATH = /^\/(?:admin|dashboard|login|signup)(?:\/|$)/;

/**
 * Where a request belongs once the dashboard has a hostname of its own, or `null` when it is
 * there already. Both hostnames keep the endpoints that every page needs, such as `/_image`.
 */
export function hostRedirectFor(url: URL, { pages, dashboard }: Hostnames): string | null {
  if (!pages || !dashboard) return null;

  const { hostname, pathname, search } = url;
  if (hostname === pages && DASHBOARD_PATH.test(pathname)) {
    return `https://${dashboard}${pathname}${search}`;
  }
  if (hostname !== dashboard || isPrivatePath(pathname) || pathname.startsWith("/_")) return null;
  return pathname === "/" ? `https://${dashboard}/admin` : `${SITE_URL}${pathname}${search}`;
}
