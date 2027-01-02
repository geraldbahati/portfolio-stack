import { relayBrowserReport } from "@portfolio-stack/analytics/server";
import type { APIRoute } from "astro";

import { relayFor } from "../lib/telemetry";
import { readVisit } from "../lib/visit-report";

const MAX_BYTES = 4096;

export const POST: APIRoute = async ({ locals, request }) =>
  relayBrowserReport(request, await relayFor(locals), {
    name: "visit",
    maxBytes: MAX_BYTES,
    toEvent(payload) {
      const visit = readVisit(payload);
      // A new ID for every report, so visits cannot be linked.
      return (
        visit && {
          event: "doors_visited",
          distinct_id: crypto.randomUUID(),
          properties: { ...visit },
        }
      );
    },
  });
