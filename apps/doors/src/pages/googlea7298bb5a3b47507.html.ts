import type { APIRoute } from "astro";

/**
 * Google Search Console verification. Google treats a redirect as a failure, and the static asset
 * handler would strip `.html`.
 */
export const GET: APIRoute = () =>
  new Response("google-site-verification: googlea7298bb5a3b47507.html\n", {
    headers: { "Content-Type": "text/html" },
  });
