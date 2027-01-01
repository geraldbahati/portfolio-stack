declare module "hls.js/light" {
  export { default } from "hls.js";
}

declare module "cloudflare:workers" {
  export const env: App.Bindings;
}

interface Navigator {
  /** Not available in Safari and Firefox. */
  readonly connection?: { readonly saveData: boolean };
}

declare namespace App {
  /** Bindings from packages/infra/alchemy.run.ts, apart from text. */
  interface Bindings {
    CF_VERSION_METADATA: { id: string };
    MONITORING_RATE_LIMIT: import("@portfolio-stack/analytics/server").RateLimiter;
  }

  interface Locals {
    /** Only set on Cloudflare. */
    cfContext?: { waitUntil: (task: Promise<unknown>) => void };
    telemetry: import("@portfolio-stack/analytics/server").ServerTelemetry;
  }
}
