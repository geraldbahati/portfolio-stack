import {
  DEFAULT_PUBLIC_SITE_SETTINGS,
  type PublicSiteSettings,
  siteSettingsWriteSchema,
} from "@portfolio-stack/api/site-settings";

import { orpc } from "./orpc";
import { readStalePublicCache, withPublicCache } from "./public-cache";
import { fetchPublicData } from "./public-request";

const CACHE_KEY = "site-settings";
const SETTINGS_FETCH_MS = 4000;
/** How long a page waits. A slower answer still arrives, and serves the next visitor. */
const PAGE_WAIT_MS = 500;
const defaults = siteSettingsWriteSchema.parse(DEFAULT_PUBLIC_SITE_SETTINGS);

function fetchPublicSiteSettings(): Promise<PublicSiteSettings> {
  return fetchPublicData("site-settings", SETTINGS_FETCH_MS, (signal) =>
    orpc.settings.getPublic(undefined, { signal }),
  );
}

export async function loadPublicSiteSettings(): Promise<PublicSiteSettings> {
  const settings = withPublicCache(CACHE_KEY, fetchPublicSiteSettings).catch(() => defaults);

  let timeout: ReturnType<typeof setTimeout> | undefined;
  const standIn = new Promise<PublicSiteSettings>((resolve) => {
    timeout = setTimeout(() => resolve(readStalePublicCache(CACHE_KEY) ?? defaults), PAGE_WAIT_MS);
  });
  try {
    return await Promise.race([settings, standIn]);
  } finally {
    clearTimeout(timeout);
  }
}
