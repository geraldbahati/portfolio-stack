import { waitUntil } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("cloudflare:workers", () => ({ waitUntil: vi.fn() }));

import { clearPublicCache, readPublicCache, withPublicCache } from "./public-cache";

afterEach(() => {
  clearPublicCache();
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("withPublicCache", () => {
  it("loads once per key until the ttl lapses", async () => {
    vi.useFakeTimers();
    const load = vi.fn().mockResolvedValue("value");

    expect(await withPublicCache("k", load)).toBe("value");
    expect(await withPublicCache("k", load)).toBe("value");
    expect(load).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(61_000);
    expect(await withPublicCache("k", load)).toBe("value");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("shares one in-flight load across concurrent callers", async () => {
    const load = vi.fn().mockResolvedValue(["a"]);

    const [first, second] = await Promise.all([
      withPublicCache("burst", load),
      withPublicCache("burst", load),
    ]);

    expect(first).toEqual(["a"]);
    expect(second).toEqual(["a"]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("keeps a shared load alive after the visitor who started it has left", async () => {
    await withPublicCache("shared", vi.fn().mockResolvedValue(["a"]));
    expect(waitUntil).toHaveBeenCalledOnce();
  });

  it("caches null so a missing record does not re-query every request", async () => {
    const load = vi.fn().mockResolvedValue(null);

    expect(await withPublicCache("missing", load)).toBeNull();
    expect(await withPublicCache("missing", load)).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("never caches a rejection", async () => {
    const load = vi.fn().mockRejectedValue(new Error("boom"));

    await expect(withPublicCache("bad", load)).rejects.toThrow("boom");
    expect(readPublicCache("bad")).toBeUndefined();

    await expect(withPublicCache("bad", load)).rejects.toThrow("boom");
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("stale public data", () => {
  it("does not extend a negative lookup during an outage", async () => {
    vi.useFakeTimers();
    const load = vi.fn().mockResolvedValueOnce(null).mockRejectedValue(new Error("offline"));
    expect(await withPublicCache("missing", load)).toBeNull();
    vi.advanceTimersByTime(60_001);
    await expect(withPublicCache("missing", load)).rejects.toThrow("offline");
  });

  it("replaces stale content when a project is unpublished", async () => {
    vi.useFakeTimers();
    const load = vi
      .fn()
      .mockResolvedValueOnce({ title: "Old" })
      .mockResolvedValueOnce(null)
      .mockRejectedValue(new Error("offline"));
    await withPublicCache("removed", load);
    vi.advanceTimersByTime(60_001);
    expect(await withPublicCache("removed", load)).toBeNull();
    vi.advanceTimersByTime(60_001);
    await expect(withPublicCache("removed", load)).rejects.toThrow("offline");
  });

  it("disables stale retention when the TTL is zero", async () => {
    const load = vi.fn().mockResolvedValueOnce("old").mockRejectedValue(new Error("offline"));
    await withPublicCache("development", load, 0);
    await expect(withPublicCache("development", load, 0)).rejects.toThrow("offline");
  });
});
