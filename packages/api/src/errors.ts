import { ORPCError } from "@orpc/server";

import type { Context } from "./context";

/** Client errors are the caller's to fix and stay out of error tracking. */
export function isExpectedProcedureError(error: unknown) {
  return error instanceof ORPCError && error.status < 500;
}

export function reportProcedureError(
  error: unknown,
  options: { path: readonly string[]; context: Pick<Context, "telemetry"> },
) {
  if (isExpectedProcedureError(error)) return;

  options.context.telemetry.captureException(error, {
    operation: `rpc.${options.path.join(".")}`,
    handled: false,
    mechanism: "middleware",
  });
}
