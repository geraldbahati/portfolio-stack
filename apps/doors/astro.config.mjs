// @ts-check

import { defineConfig, envField } from "astro/config";

export default defineConfig({
  output: "server",
  trailingSlash: "never",
  devToolbar: { enabled: false },
  redirects: { "/privacy-policy": "/privacy" },
  build: {
    inlineStylesheets: "always",
  },
  env: {
    schema: {
      // Public data, so local development can read it from production.
      PUBLIC_SERVER_URL: envField.string({
        access: "public",
        context: "server",
        default: "https://portfolio-api.geraldbahati.dev",
      }),
      PUBLIC_CLASSIC_URL: envField.string({ access: "public", context: "server", optional: true }),
      /** Canonical hostname. All others redirect here. */
      PUBLIC_HOSTNAME: envField.string({ access: "public", context: "server", optional: true }),
      /** Errors are only logged without it. */
      PUBLIC_POSTHOG_KEY: envField.string({ access: "public", context: "server", optional: true }),
      ENVIRONMENT: envField.string({
        access: "public",
        context: "server",
        default: "development",
      }),
    },
  },
  vite: {
    build: {
      // three.js is one big chunk; splitting it only adds round trips.
      chunkSizeWarningLimit: 800,
    },
    optimizeDeps: {
      include: ["three", "hls.js/light"],
    },
  },
});
