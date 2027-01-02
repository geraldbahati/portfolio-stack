import type { APIRoute } from "astro";

import { stillSource } from "../../lib/stream";

const FETCH_MS = 8000;

/** Stream's CORS headers do not let WebGL read a still, so serve it from this site. */
export const GET: APIRoute = async ({ locals, params }) => {
  const source = stillSource(params.name ?? "");
  if (!source) return new Response(null, { status: 404 });
  try {
    const still = await fetch(source, { signal: AbortSignal.timeout(FETCH_MS) });
    if (!still.ok) throw new Error(`Stream has answered with ${still.status}`);
    return new Response(still.body, {
      headers: {
        "Content-Type": still.headers.get("Content-Type") ?? "image/jpeg",
        "Cache-Control": "public, max-age=86400, s-maxage=604800",
      },
    });
  } catch (error) {
    locals.telemetry.captureException(error, {
      operation: "doors.still",
      fingerprint: "doors.still",
      level: "warning",
      context: { still: params.name },
    });
    return new Response(null, { status: 502 });
  }
};
