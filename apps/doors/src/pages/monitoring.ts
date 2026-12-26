import { handleMonitoringRequest } from "@portfolio-stack/analytics/server";
import type { APIRoute } from "astro";

import { relayFor } from "../lib/telemetry";

export const POST: APIRoute = async ({ locals, request }) =>
  handleMonitoringRequest(request, await relayFor(locals));
