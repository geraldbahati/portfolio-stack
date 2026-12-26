import { PUBLIC_CLASSIC_URL, PUBLIC_HOSTNAME } from "astro:env/server";
import { defineMiddleware } from "astro:middleware";

import { STREAM } from "./lib/stream";
import { telemetryFor } from "./lib/telemetry";

const INSIGHTS = "https://static.cloudflareinsights.com https://cloudflareinsights.com";

const policy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${import.meta.env.DEV ? " 'unsafe-eval'" : ""} ${INSIGHTS}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  `media-src 'self' blob: ${STREAM}`,
  `connect-src 'self' blob: data: ${STREAM} ${INSIGHTS}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(import.meta.env.DEV ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const HEADERS: Record<string, string> = {
  "Content-Security-Policy": policy,
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
};
/** A page is on its way before anybody knows whether its words will come, so no copy may be kept. */
const PAGE_CACHE = "public, max-age=0, must-revalidate";
/** What only the classic site has: the dashboard, and the legal pages for its cookies and its form. */
const CLASSIC = /^\/(?:admin|login|privacy|imprint)(?:\/|$)/;

export const onRequest = defineMiddleware(async (context, next) => {
  const { locals, redirect, routePattern, url } = context;
  if (PUBLIC_CLASSIC_URL && CLASSIC.test(url.pathname)) {
    return redirect(new URL(url.pathname + url.search, PUBLIC_CLASSIC_URL).href);
  }
  if (PUBLIC_HOSTNAME && url.hostname !== PUBLIC_HOSTNAME) {
    return redirect(`https://${PUBLIC_HOSTNAME}${url.pathname}${url.search}`, 301);
  }
  locals.telemetry = await telemetryFor(context);
  const response = await next().catch((error) => {
    locals.telemetry.captureException(error, {
      operation: `doors.render ${routePattern}`,
      handled: false,
      mechanism: "middleware",
    });
    throw error;
  });
  for (const [name, value] of Object.entries(HEADERS)) response.headers.set(name, value);
  if (response.ok && !response.headers.has("Cache-Control")) {
    response.headers.set("Cache-Control", PAGE_CACHE);
  }
  if (!import.meta.env.DEV) {
    response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  }
  return response;
});
