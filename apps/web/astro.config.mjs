// @ts-check

import { readdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import posthogRollupPlugin from "@posthog/rollup-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, envField } from "astro/config";

import { siteImages } from "./vite-plugin-site-images";

const isE2e = process.env.E2E_MODE === "true";

/** @typedef {import("@posthog/rollup-plugin").PostHogRollupPluginOptions} SourceMapUpload */

/**
 * posthog-cli's own variable names, so the same values work for the CLI.
 *
 * @returns {SourceMapUpload | null}
 */
function sourceMapUploadFromEnv() {
  const personalApiKey = process.env.POSTHOG_CLI_API_KEY;
  const projectId = process.env.POSTHOG_CLI_PROJECT_ID;
  if (!personalApiKey || !projectId) return null;
  return {
    personalApiKey,
    projectId,
    host: process.env.POSTHOG_CLI_HOST || "https://eu.posthog.com",
  };
}

/**
 * Uploads the maps of the browser bundle and deletes them before the assets are
 * deployed. The plugin's global `config` hook is dropped, because only the client
 * environment needs maps.
 *
 * @param {SourceMapUpload} upload
 * @returns {import("vite").Plugin}
 */
function posthogSourceMaps(upload) {
  const { config: _globalConfig, ...plugin } = /** @type {import("vite").Plugin} */ (
    posthogRollupPlugin({
      ...upload,
      sourcemaps: { releaseName: "portfolio-web", deleteAfterUpload: true, ...upload.sourcemaps },
    })
  );
  return { ...plugin, applyToEnvironment: (environment) => environment.name === "client" };
}

/**
 * Astro inlines some small scripts into HTML after bundling and leaves their maps
 * behind, where the plugin does not look for them.
 *
 * @returns {import("astro").AstroIntegration}
 */
function stripPublishedSourceMaps() {
  return {
    name: "portfolio:strip-published-source-maps",
    hooks: {
      async "astro:build:done"({ dir, logger }) {
        const root = fileURLToPath(dir);
        const maps = (await readdir(root, { recursive: true })).filter((file) =>
          file.endsWith(".map"),
        );
        await Promise.all(maps.map((file) => rm(`${root}/${file}`, { force: true })));
        if (maps.length > 0) logger.info(`removed ${maps.length} unpublished source maps`);
      },
    },
  };
}

/** @param {{ sourceMapUpload?: SourceMapUpload | null }} [options] */
export function createAstroConfig({ sourceMapUpload = sourceMapUploadFromEnv() } = {}) {
  return defineConfig({
    output: "server",
    // The development overlay gets in the way of browser tests.
    devToolbar: { enabled: !isE2e },
    prefetch: {
      prefetchAll: false,
      defaultStrategy: "hover",
    },
    build: {
      inlineStylesheets: "always",
    },
    integrations: [
      {
        name: "portfolio:keep-page-script",
        hooks: {
          "astro:config:setup"({ injectScript }) {
            injectScript("page", "void 0;");
          },
        },
      },
      ...(sourceMapUpload ? [stripPublishedSourceMaps()] : []),
    ],
    env: {
      schema: {
        PUBLIC_SERVER_URL: envField.string({
          access: "public",
          context: "client",
          default: "http://localhost:3000",
        }),
        PUBLIC_POSTHOG_KEY: envField.string({
          access: "public",
          context: "client",
          optional: true,
        }),
        PUBLIC_POSTHOG_HOST: envField.string({
          access: "public",
          context: "client",
          default: "/gbx",
        }),
        PUBLIC_TURNSTILE_SITE_KEY: envField.string({
          access: "public",
          context: "client",
          optional: true,
        }),
        PUBLIC_STREAM_CUSTOMER: envField.string({
          access: "public",
          context: "client",
          default: "customer-pdxnd9di8ybc2kur.cloudflarestream.com",
        }),
        PUBLIC_MEDIA_ORIGIN: envField.string({
          access: "public",
          context: "client",
          default: "https://media.geraldbahati.dev",
        }),
        PUBLIC_IMAGE_TRANSFORM_ZONE: envField.string({
          access: "public",
          context: "client",
          default: "media.geraldbahati.dev",
        }),
        PUBLIC_GOOGLE_SITE_VERIFICATION: envField.string({
          access: "public",
          context: "client",
          optional: true,
        }),
        // Unset outside production, where one host answers for everything.
        PUBLIC_HOSTNAME: envField.string({ access: "public", context: "server", optional: true }),
        PUBLIC_DASHBOARD_HOSTNAME: envField.string({
          access: "public",
          context: "server",
          optional: true,
        }),
        ENVIRONMENT: envField.string({
          access: "public",
          context: "server",
          default: "development",
        }),
      },
    },
    image: {
      domains: ["media.geraldbahati.dev"],
      remotePatterns: [{ protocol: "https", hostname: "media.geraldbahati.dev" }],
    },
    vite: {
      cacheDir: isE2e ? "node_modules/.vite-e2e" : "node_modules/.vite",
      // Vite's startup scan misses these. Finding one later reloads the program and aborts every
      // request in flight, which made the end-to-end tests flaky.
      optimizeDeps: {
        include: [
          "@orpc/client",
          "@orpc/client/fetch",
          "better-auth/client",
          "hls.js",
          "@portfolio-stack/analytics > posthog-js",
          "@portfolio-stack/analytics > @posthog/core/error-tracking",
          "zod",
        ],
      },
      build: {
        chunkSizeWarningLimit: 600,
      },
      ...(sourceMapUpload ? { environments: { client: { build: { sourcemap: "hidden" } } } } : {}),
      plugins: [
        siteImages(),
        tailwindcss(),
        ...(sourceMapUpload ? [posthogSourceMaps(sourceMapUpload)] : []),
      ],
    },
  });
}

export default createAstroConfig();
