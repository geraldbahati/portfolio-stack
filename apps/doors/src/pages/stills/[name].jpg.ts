import type { APIRoute } from "astro";

import { stillSource } from "../../lib/stream";

const FETCH_MS = 8000;

/**
 * Stream lets only its own player read the pixels of a still, and the cinema has to project them.
 * Passing them through this site makes them readable.
 */
export const GET: APIRoute = async ({ params }) => {
  const source = stillSource(params.name ?? "");
  if (!source) return new Response(null, { status: 404 });
  const still = await fetch(source, { signal: AbortSignal.timeout(FETCH_MS) }).catch(() => null);
  if (!still?.ok) return new Response(null, { status: 502 });
  return new Response(still.body, {
    headers: {
      "Content-Type": still.headers.get("Content-Type") ?? "image/jpeg",
      "Cache-Control": "public, max-age=86400, s-maxage=604800",
    },
  });
};
