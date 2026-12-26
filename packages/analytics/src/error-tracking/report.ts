import { z } from "zod";

import { sanitizeUrl } from "../privacy/url";
import { EXCEPTION_LIMITS, type NormalizedException, normalizeExceptionList } from "./normalize";

/**
 * The only payload that `/monitoring` relays. Every field is bounded and unknown keys are rejected.
 * The endpoint supplies the project token, the event name and the release.
 */
const frameSchema = z
  .object({
    platform: z.literal("web:javascript"),
    filename: z.string().max(EXCEPTION_LIMITS.location).optional(),
    function: z.string().max(EXCEPTION_LIMITS.functionName).optional(),
    module: z.string().max(EXCEPTION_LIMITS.module).optional(),
    lineno: z.number().int().nonnegative().optional(),
    colno: z.number().int().nonnegative().optional(),
    abs_path: z.string().max(EXCEPTION_LIMITS.location).optional(),
    in_app: z.boolean().optional(),
    chunk_id: z.string().max(EXCEPTION_LIMITS.chunkId).optional(),
  })
  .strict();

const exceptionSchema = z
  .object({
    type: z.string().max(EXCEPTION_LIMITS.type).optional(),
    value: z.string().max(EXCEPTION_LIMITS.value).optional(),
    mechanism: z
      .object({
        handled: z.boolean().optional(),
        type: z.enum(["generic", "onuncaughtexception", "onunhandledrejection"]).optional(),
        synthetic: z.boolean().optional(),
      })
      .strict()
      .optional(),
    stacktrace: z
      .object({
        type: z.literal("raw"),
        frames: z.array(frameSchema).max(EXCEPTION_LIMITS.frames).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const browserExceptionReportSchema = z
  .object({
    distinct_id: z.string().min(1).max(200),
    timestamp: z.iso.datetime().optional(),
    properties: z
      .object({
        $exception_list: z.array(exceptionSchema).min(1).max(EXCEPTION_LIMITS.chain),
        $exception_level: z.enum(["fatal", "error", "warning", "info"]).optional(),
        $exception_fingerprint: z.string().max(200).optional(),
        $current_url: z.string().max(2_048).optional(),
        $session_id: z.string().max(200).optional(),
        $release_id: z.string().max(200).optional(),
        operation: z.string().max(120).optional(),
      })
      .strict(),
  })
  .strict();

export type BrowserExceptionPayload = {
  distinct_id: string;
  timestamp?: string;
  properties: {
    $exception_list: NormalizedException[];
    $exception_level?: "fatal" | "error" | "warning" | "info";
    $exception_fingerprint?: string;
    $current_url?: string;
    $session_id?: string;
    $release_id?: string;
    operation?: string;
  };
};

/** Applies every browser-side filter again, for clients that are outdated or hostile. */
export function parseBrowserExceptionReport(input: unknown): BrowserExceptionPayload | null {
  const parsed = browserExceptionReportSchema.safeParse(input);
  if (!parsed.success) return null;

  const report = parsed.data;
  const currentUrl = sanitizeUrl(report.properties.$current_url);
  const { $current_url: _discarded, ...properties } = report.properties;
  return {
    ...report,
    properties: {
      ...properties,
      $exception_list: normalizeExceptionList(properties.$exception_list, "web:javascript"),
      ...(currentUrl ? { $current_url: currentUrl } : {}),
    },
  };
}
