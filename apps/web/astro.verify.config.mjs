import { distilledCloudflare } from "@alchemy.run/cloudflare-frameworks/astro/cloudflare";

import { createAstroConfig } from "./astro.config.mjs";

// Verification must stay local even when the developer has upload credentials.
const config = createAstroConfig({ sourceMapUpload: null });

/**
 * A production build that deploys nothing, for CI and local checks. Alchemy injects the same
 * adapter in real deployments.
 */
export default {
  ...config,
  integrations: [
    ...(config.integrations ?? []),
    distilledCloudflare({
      prerenderEnvironment: "node",
      vite: {
        compatibilityDate: "2026-07-11",
        compatibilityFlags: ["nodejs_compat"],
      },
    }),
  ],
};
