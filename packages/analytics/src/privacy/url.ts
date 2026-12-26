/** An allowlist cannot leak a parameter that nobody thought of. */
const ALLOWED_QUERY_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "ref",
  "page",
  "category",
]);

/** Only these keys are scrubbed, so the cost does not grow with the event. */
const URL_PROPERTY_KEYS = [
  "$current_url",
  "$referrer",
  "$initial_current_url",
  "$initial_referrer",
  "$session_entry_url",
  "$session_entry_referrer",
  "$prev_pageview_url",
  "destination",
] as const;

const NESTED_PROPERTY_KEYS = ["$set", "$set_once"] as const;

const MAX_URL_LENGTH = 2_048;
const RELATIVE_BASE = "https://relative.invalid";

/**
 * Keeps the origin, the path and the allowed query parameters. A destination such as `mailto:`
 * keeps only its scheme.
 */
export function sanitizeUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string" || raw.length === 0) return undefined;

  const relative = raw.startsWith("/") && !raw.startsWith("//");
  let url: URL;
  try {
    url = relative ? new URL(raw, RELATIVE_BASE) : new URL(raw);
  } catch {
    return undefined;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return url.protocol;
  }

  url.username = "";
  url.password = "";
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (!ALLOWED_QUERY_PARAMS.has(key)) url.searchParams.delete(key);
  }

  const sanitized = relative ? `${url.pathname}${url.search}` : url.toString();
  if (sanitized.length <= MAX_URL_LENGTH) return sanitized;
  return relative ? url.pathname.slice(0, MAX_URL_LENGTH) : `${url.origin}${url.pathname}`;
}

function scrubUrlKeys(properties: Record<string, unknown>) {
  for (const key of URL_PROPERTY_KEYS) {
    if (!(key in properties)) continue;
    const sanitized = sanitizeUrl(properties[key]);
    if (sanitized) properties[key] = sanitized;
    else delete properties[key];
  }
}

export function scrubUrlProperties<T extends Record<string, unknown>>(properties: T): T {
  const scrubbed: Record<string, unknown> = { ...properties };
  scrubUrlKeys(scrubbed);

  for (const key of NESTED_PROPERTY_KEYS) {
    const nested = scrubbed[key];
    if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      const copy = { ...(nested as Record<string, unknown>) };
      scrubUrlKeys(copy);
      scrubbed[key] = copy;
    }
  }

  return scrubbed as T;
}

/** Absolute URLs embedded in text; trailing punctuation is not part of the URL. */
const URL_IN_TEXT = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>`]+[^\s"'<>`.,;:!?)\]}]/gi;
/** Field names whose value is a credential, optionally prefixed (`db_password`, `x-api-key`). */
const SECRET_NAME = String.raw`(?:[\w-]*[_-])?(?:access_token|refresh_token|id_token|client_secret|api[_-]?key|apikey|token|secret|password|passphrase|passwd|pwd|signature|sig|session(?:_?id)?|cookie|credentials?)`;
/**
 * Covers `token=v`, `password: v`, JSON, JSON escaped inside a string, and values cut off before
 * their closing quote.
 */
const SECRET_FIELD = new RegExp(
  String.raw`(\\?["']?)\b(${SECRET_NAME})\1(\s*[=:]\s*)(?!\[redacted\])(?:(\\")(?:(?!\\").)*(?:\\"|$)|(["'])(?:(?!\5)[^\\]|\\.)*(?:\5|$)|[^\s"'&,;}\]]+)`,
  "gi",
);
/** Keep the field name and its quoting so the message stays readable; drop only the value. */
function redactField(
  match: string,
  keyQuote: string,
  name: string,
  separator: string,
  escapedQuote: string | undefined,
  quote: string | undefined,
) {
  const valueQuote = escapedQuote ?? quote ?? "";
  const opening = `${keyQuote}${name}${keyQuote}${separator}${valueQuote}`;
  // A value truncated mid-string has no closing quote; do not invent one.
  const closed = valueQuote !== "" && match.length > opening.length && match.endsWith(valueQuote);
  return `${opening}[redacted]${closed ? valueQuote : ""}`;
}

const SECRET_HEADER = /\b((?:proxy-)?authorization|(?:set-)?cookie)(\s*:\s*)(?!\s*["'])[^\r\n]+/gi;
const BEARER_TOKEN = /\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi;
const JWT = /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}/g;
const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

/** Redaction is linear in its input; this bounds the input before any pattern runs. */
const MAX_REDACTION_INPUT = 8_192;

/**
 * Messages from drivers, providers and the browser can echo request URLs, headers and input values.
 */
export function redactFreeText(value: string, maxLength = 1_024): string {
  const redacted = value
    .slice(0, MAX_REDACTION_INPUT)
    .replace(URL_IN_TEXT, (url) => sanitizeUrl(url) ?? "[url]")
    .replace(SECRET_HEADER, "$1$2[redacted]")
    .replace(SECRET_FIELD, redactField)
    .replace(BEARER_TOKEN, "$1 [redacted]")
    .replace(JWT, "[jwt]")
    .replace(EMAIL_PATTERN, "[email]");
  return redacted.length > maxLength ? `${redacted.slice(0, maxLength - 1)}…` : redacted;
}

/**
 * An inline script's frame carries the full page URL, so the query and the fragment are dropped.
 */
export function sanitizeFrameLocation(raw: string, maxLength = 1_024): string {
  let location = raw;
  try {
    const url = new URL(raw);
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    location = url.toString();
  } catch {
    // Not a URL (a bare module name such as `index.js`): cut at the first query or fragment.
    location = raw.split(/[?#]/, 1)[0] ?? "";
  }
  return location.slice(0, maxLength);
}
