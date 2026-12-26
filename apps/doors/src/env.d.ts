declare module "hls.js/light" {
  export { default } from "hls.js";
}

declare module "cloudflare:workers" {
  export const env: App.Bindings;
}

interface Navigator {
  /** Safari and Firefox keep it to themselves. */
  readonly connection?: { readonly saveData: boolean };
}

declare namespace App {
  /** What packages/infra/alchemy.run.ts gives the Worker, apart from text. */
  interface Bindings {
    CF_VERSION_METADATA: { id: string };
    MONITORING_RATE_LIMIT: import("@portfolio-stack/analytics/server").RateLimiter;
  }

  interface Locals {
    /** What Cloudflare knows about the request. Local servers know nothing. */
    cfContext?: { waitUntil: (task: Promise<unknown>) => void };
    telemetry: import("@portfolio-stack/analytics/server").ServerTelemetry;
  }
}
