import {
  DEFAULT_PUBLIC_SITE_SETTINGS,
  siteSettingsWriteSchema,
} from "@portfolio-stack/api/site-settings";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getPublic, captureException } = vi.hoisted(() => ({
  getPublic: vi.fn(),
  captureException: vi.fn(),
}));
vi.mock("./orpc", () => ({ orpc: { settings: { getPublic } } }));
vi.mock("../observability/server-telemetry", () => ({ captureWebException: captureException }));
vi.mock("cloudflare:workers", () => ({ waitUntil: vi.fn() }));

import { clearPublicCache } from "./public-cache";
import { loadPublicSiteSettings } from "./site-settings";

const defaults = siteSettingsWriteSchema.parse(DEFAULT_PUBLIC_SITE_SETTINGS);

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  clearPublicCache();
});
afterEach(() => vi.useRealTimers());

describe("public settings resilience", () => {
  it("retains recently configured settings when refreshing fails", async () => {
    const settings = { contactEmail: "owner@example.com" };
    getPublic.mockResolvedValueOnce(settings).mockRejectedValue(new Error("offline"));
    expect(await loadPublicSiteSettings()).toEqual(settings);
    await vi.advanceTimersByTimeAsync(60_001);
    expect(await loadPublicSiteSettings()).toEqual(settings);
    expect(captureException).toHaveBeenCalledOnce();
  });

  it("lets a page go out with the defaults, and the next one with the slow answer", async () => {
    const settings = { contactEmail: "owner@example.com" };
    getPublic.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(settings), 900)),
    );
    const pending = loadPublicSiteSettings();
    await vi.advanceTimersByTimeAsync(500);
    expect(await pending).toEqual(defaults);
    await vi.advanceTimersByTimeAsync(400);
    expect(await loadPublicSiteSettings()).toEqual(settings);
    expect(getPublic).toHaveBeenCalledOnce();
    expect(captureException).not.toHaveBeenCalled();
  });

  it("prefers the last settings to the defaults while newer ones are slow", async () => {
    const settings = { contactEmail: "owner@example.com" };
    getPublic.mockResolvedValueOnce(settings).mockReturnValue(new Promise(() => {}));
    await loadPublicSiteSettings();
    await vi.advanceTimersByTimeAsync(60_001);
    const pending = loadPublicSiteSettings();
    await vi.advanceTimersByTimeAsync(500);
    expect(await pending).toEqual(settings);
  });

  it("cancels and reports a request that never ends, and does not cache the defaults", async () => {
    let signal: AbortSignal | undefined;
    getPublic.mockImplementationOnce((_input, options) => {
      signal = options.signal;
      return new Promise(() => {});
    });
    const pending = loadPublicSiteSettings();
    await vi.advanceTimersByTimeAsync(4000);
    expect(await pending).toEqual(defaults);
    expect(signal?.aborted).toBe(true);
    expect(captureException).toHaveBeenCalledOnce();
    getPublic.mockResolvedValue({ contactEmail: "recovered@example.com" });
    expect(await loadPublicSiteSettings()).toEqual({ contactEmail: "recovered@example.com" });
  });
});
