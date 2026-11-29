import {
  DEFAULT_PUBLIC_SITE_SETTINGS,
  siteSettingsWriteSchema,
} from "@portfolio-stack/api/site-settings";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { listPublished, getBySlug, getPublic, captureException } = vi.hoisted(() => ({
  listPublished: vi.fn(),
  getBySlug: vi.fn(),
  getPublic: vi.fn(),
  captureException: vi.fn(),
}));
vi.mock("./orpc", () => ({
  orpc: {
    projects: { listPublished, getBySlug },
    settings: { getPublic },
  },
}));
vi.mock("../observability/server-telemetry", () => ({ captureWebException: captureException }));

import { clearPublicCache } from "./public-cache";
import { loadPublishedProjectsWithSettings, loadPublishedProjectWithSettings } from "./public-page";
import { PublicDataUnavailableError } from "./public-request";
import { loadPublicSiteSettings } from "./site-settings";

const defaultSettings = siteSettingsWriteSchema.parse(DEFAULT_PUBLIC_SITE_SETTINGS);

function delayed<T>(value: T, ms: number): Promise<T> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(value), ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  clearPublicCache();
});
afterEach(() => vi.useRealTimers());

describe("overlapping public-page data reads", () => {
  it("starts project-list and site-settings reads together", async () => {
    const projects = [{ id: "alpha" }];
    const settings = { ...defaultSettings, location: "Nairobi, KE" };
    listPublished.mockImplementation(() => delayed(projects, 300));
    getPublic.mockImplementation(() => delayed(settings, 200));

    let settled = false;
    const pending = loadPublishedProjectsWithSettings().then((result) => {
      settled = true;
      return result;
    });

    expect(listPublished).toHaveBeenCalledOnce();
    expect(getPublic).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(299);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toBe(true);
    expect(await pending).toEqual({ projects, siteSettings: settings });
  });

  it("overlaps project-detail and site-settings reads", async () => {
    const study = { project: { id: "alpha" } };
    const settings = { ...defaultSettings, availability: "Booked" };
    getBySlug.mockImplementation(() => delayed(study, 150));
    getPublic.mockImplementation(() => delayed(settings, 250));

    let settled = false;
    const pending = loadPublishedProjectWithSettings("alpha").then((result) => {
      settled = true;
      return result;
    });

    expect(getBySlug).toHaveBeenCalledOnce();
    expect(getPublic).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(249);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toBe(true);
    expect(await pending).toEqual({ study, siteSettings: settings });
  });

  it("preserves project outage handling and shares in-flight settings for a 500 fallback", async () => {
    const settings = { ...defaultSettings, location: "Nairobi, KE" };
    listPublished.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          setTimeout(() => reject(new Error("offline")), 50);
        }),
    );
    getPublic.mockImplementation(() => delayed(settings, 200));

    const failure = expect(loadPublishedProjectsWithSettings()).rejects.toBeInstanceOf(
      PublicDataUnavailableError,
    );
    await vi.advanceTimersByTimeAsync(50);
    await failure;

    const fallbackSettings = loadPublicSiteSettings();
    expect(getPublic).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(150);
    expect(await fallbackSettings).toEqual(settings);
  });

  it("returns null for missing projects without waiting on hanging settings so a 404 shares the in-flight fetch", async () => {
    let settingsSignal: AbortSignal | undefined;
    getBySlug.mockImplementation(() => delayed(null, 50));
    getPublic.mockImplementation((_input, options) => {
      settingsSignal = options.signal;
      return new Promise(() => {});
    });

    const missing = loadPublishedProjectWithSettings("missing");
    await vi.advanceTimersByTimeAsync(50);
    expect(await missing).toBeNull();
    expect(settingsSignal?.aborted).toBe(false);

    const fallbackSettings = loadPublicSiteSettings();
    expect(getPublic).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(450);
    expect(await fallbackSettings).toEqual(defaultSettings);
    expect(settingsSignal?.aborted).toBe(true);
    expect(captureException).toHaveBeenCalledOnce();
  });
});
