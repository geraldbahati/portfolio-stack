import type { ServerTelemetry } from "@portfolio-stack/analytics/server";
import { type AuditActor, type AuditEntry, writeAuditLog } from "@portfolio-stack/db/audit";

export type AuditedOperation = {
  actor: AuditActor;
  telemetry: ServerTelemetry;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  /**
   * Whether an error proves that the operation did not happen, such as a 4xx from the provider.
   * Everything else is ambiguous, because the work may have finished before the response was lost.
   */
  isDefinitiveFailure?: (error: unknown) => boolean;
};

/**
 * For operations on an external system, which cannot share a transaction with the audit log. The
 * intent is recorded first. An ambiguous failure leaves it pending, and the reconciler finds out
 * what happened.
 */
export async function runAuditedOperation<T>(
  operation: AuditedOperation,
  execute: () => Promise<T>,
): Promise<T> {
  const operationId = crypto.randomUUID();
  const telemetry = operation.telemetry.withContext({ operation_id: operationId });
  const entry = (outcome: AuditEntry["outcome"]): AuditEntry => ({
    action: operation.action,
    entityType: operation.entityType,
    entityId: operation.entityId,
    metadata: operation.metadata,
    outcome,
    operationId,
  });

  await writeAuditLog(operation.actor, entry("pending"));

  let result: T;
  try {
    result = await execute();
  } catch (error) {
    if (!operation.isDefinitiveFailure?.(error)) {
      console.warn({
        event: "audit_operation_unresolved",
        action: operation.action,
        operation_id: operationId,
      });
      throw error;
    }
    try {
      await writeAuditLog(operation.actor, entry("failed"));
    } catch (auditError) {
      telemetry.captureException(auditError, {
        operation: "audit.record_failure",
        context: { action: operation.action },
      });
    }
    throw error;
  }

  try {
    await writeAuditLog(operation.actor, entry("succeeded"));
  } catch (auditError) {
    telemetry.captureException(auditError, {
      operation: "audit.record_success",
      level: "warning",
      context: { action: operation.action },
    });
  }
  return result;
}
