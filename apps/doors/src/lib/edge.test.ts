import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { remember } from "./edge";

const KEY = new URL("https://example.com/answer");
const MINUTE = 60_000;

const failed = vi.fn();

/** Asks, and waits for whatever goes on behind the visitor's back. */
async function visit(ask: () => Promise<string>) {
  const tasks: Promise<unknown>[] = [];
  const answer = await remember(KEY, ask, { later: (task) => tasks.push(task), failed });
  await Promise.all(tasks);
  return answer;
}

describe("remember", () => {
  beforeEach(() => {
    const kept = new Map<string, Response>();
    failed.mockReset();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.stubGlobal("caches", {
      open: async () => ({
        match: async (key: URL) => kept.get(key.href)?.clone(),
        put: async (key: URL, answer: Response) => void kept.set(key.href, answer),
      }),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("asks once, and again behind the back of whoever comes a minute later", async () => {
    const ask = vi.fn(async () => `answer ${ask.mock.calls.length}`);
    expect(await visit(ask)).toBe("answer 1");
    expect(await visit(ask)).toBe("answer 1");
    expect(ask).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(2 * MINUTE);
    expect(await visit(ask)).toBe("answer 1");
    expect(await visit(ask)).toBe("answer 2");
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("goes on with the last answer while the source is out of order, and says why", async () => {
    const reason = new Error("out of order");
    await visit(async () => "good");
    expect(failed).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2 * MINUTE);
    expect(await visit(() => Promise.reject(reason))).toBe("good");
    expect(await visit(() => Promise.reject(reason))).toBe("good");
    expect(failed).toHaveBeenCalledWith(reason);
  });

  it("never keeps a failure", async () => {
    await expect(visit(() => Promise.reject(new Error("out of order")))).rejects.toThrow();
    expect(await visit(async () => "good")).toBe("good");
  });
});
