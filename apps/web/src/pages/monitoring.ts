import { PUBLIC_POSTHOG_KEY } from "astro:env/client";
import { env } from "cloudflare:workers";
import { handleMonitoringRequest, type RateLimiter } from "@portfolio-stack/analytics/server";
import type { APIRoute } from "astro";

import { webTelemetry } from "../lib/observability/server-telemetry";

export const prerender = false;

type MonitoringBindings = { MONITORING_RATE_LIMIT?: RateLimiter };

export const POST: APIRoute = ({ request }) =>
  handleMonitoringRequest(request, {
    enabled: Boolean(PUBLIC_POSTHOG_KEY),
    telemetry: webTelemetry(),
    limiter: (env as MonitoringBindings).MONITORING_RATE_LIMIT,
  });
