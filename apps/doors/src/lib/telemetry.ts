import { ENVIRONMENT, PUBLIC_POSTHOG_KEY } from "astro:env/server";
import {
  createServerTelemetry,
  type RelayDeps,
  type ServerTelemetry,
} from "@portfolio-stack/analytics/server";
import type { APIContext } from "astro";

/** What the Worker has been given. A local server runs in Node, and has nothing to give. */
const bindings: Promise<Partial<App.Bindings>> = import("cloudflare:workers").then(
  ({ env }) => env,
  () => ({}),
);

export async function telemetryFor({
  locals,
  request,
  url,
}: Pick<APIContext, "locals" | "request" | "url">): Promise<ServerTelemetry> {
  const { CF_VERSION_METADATA } = await bindings;
  return createServerTelemetry(
    {
      apiKey: PUBLIC_POSTHOG_KEY,
      service: "doors",
      environment: ENVIRONMENT,
      release: CF_VERSION_METADATA?.id,
      defer: (task) => locals.cfContext?.waitUntil(task),
    },
    {
      request_id: request.headers.get("cf-ray") ?? crypto.randomUUID(),
      $current_url: url.href,
    },
  );
}

export async function relayFor({ telemetry }: App.Locals): Promise<RelayDeps> {
  const { MONITORING_RATE_LIMIT } = await bindings;
  return { enabled: Boolean(PUBLIC_POSTHOG_KEY), telemetry, limiter: MONITORING_RATE_LIMIT };
}
