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
      // Published projects and contact links are public, so local work reads the live ones.
      PUBLIC_SERVER_URL: envField.string({
        access: "public",
        context: "server",
        default: "https://portfolio-api.geraldbahati.dev",
      }),
      /** Where the first site and its dashboard are. */
      PUBLIC_CLASSIC_URL: envField.string({ access: "public", context: "server", optional: true }),
      /** Every other hostname leads to this one. */
      PUBLIC_HOSTNAME: envField.string({ access: "public", context: "server", optional: true }),
      /** Without it, problems are only logged. */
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
      // three.js is one indivisible renderer; splitting it only adds round trips.
      chunkSizeWarningLimit: 800,
    },
    optimizeDeps: {
      include: ["three", "hls.js/light"],
    },
  },
});
