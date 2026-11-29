import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/**/*.test.ts", "apps/**/*.test.ts"],
    environment: "node",
    // Node 25+ exposes its own `localStorage` global, which is undefined
    // without --localstorage-file and shadows happy-dom's implementation.
    execArgv: ["--no-experimental-webstorage"],
  },
});
