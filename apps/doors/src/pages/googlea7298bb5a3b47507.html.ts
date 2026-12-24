import type { APIRoute } from "astro";

/**
 * Shows Google Search Console who owns the domain. Google takes a redirect for a failure, and the
 * handler of static files would redirect to a name without ".html".
 */
export const GET: APIRoute = () =>
  new Response("google-site-verification: googlea7298bb5a3b47507.html\n", {
    headers: { "Content-Type": "text/html" },
  });
