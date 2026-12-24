import { distilledCloudflare } from "@alchemy.run/cloudflare-frameworks/astro/cloudflare";

import config from "./astro.config.mjs";

/** A deployment-free production build. Alchemy injects the same adapter in real deployments. */
export default {
  ...config,
  integrations: [
    distilledCloudflare({
      prerenderEnvironment: "node",
      vite: {
        compatibilityDate: "2026-07-11",
        compatibilityFlags: ["nodejs_compat"],
      },
    }),
  ],
};
