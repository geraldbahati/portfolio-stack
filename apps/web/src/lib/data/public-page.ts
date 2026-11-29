import type { PublishedCaseStudy, PublishedProject } from "@portfolio-stack/api/routers/projects";
import type { PublicSiteSettings } from "@portfolio-stack/api/site-settings";

import { loadPublishedProject, loadPublishedProjects } from "./projects";
import { loadPublicSiteSettings } from "./site-settings";

export async function loadPublishedProjectsWithSettings(): Promise<{
  projects: PublishedProject[];
  siteSettings: PublicSiteSettings;
}> {
  const [projects, siteSettings] = await Promise.all([
    loadPublishedProjects(),
    loadPublicSiteSettings(),
  ]);
  return { projects, siteSettings };
}

export async function loadPublishedProjectWithSettings(
  slug: string,
): Promise<{ study: PublishedCaseStudy; siteSettings: PublicSiteSettings } | null> {
  const siteSettingsPromise = loadPublicSiteSettings();
  const study = await loadPublishedProject(slug);
  if (!study) {
    // The 404 page's layout reuses the in-flight settings read instead of starting another.
    return null;
  }
  return { study, siteSettings: await siteSettingsPromise };
}
