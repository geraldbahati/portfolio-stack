import { fileURLToPath } from "node:url";

import { afterEach, expect, it, vi } from "vitest";

import { createAstroConfig } from "./astro.config.mjs";

afterEach(() => {
  vi.restoreAllMocks();
});

it("finds the PostHog CLI that a production build uploads source maps with", () => {
  vi.spyOn(process, "cwd").mockReturnValue(fileURLToPath(new URL(".", import.meta.url)));

  expect(() =>
    createAstroConfig({ sourceMapUpload: { personalApiKey: "unused", projectId: "1" } }),
  ).not.toThrow();
});
