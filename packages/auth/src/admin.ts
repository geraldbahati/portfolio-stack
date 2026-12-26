/**
 * In code instead of the environment, so that a change of who can edit content needs a reviewed
 * commit.
 */
export const ADMIN_EMAILS = ["hello@geraldbahati.dev"] as const;
export const E2E_ADMIN_EMAIL = "e2e-admin@geraldbahati.dev";

export function isAllowedAdminEmail(
  email: string | null | undefined,
  environment?: string,
): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (
    ADMIN_EMAILS.some((allowed) => allowed === normalized) ||
    (environment === "test" && normalized === E2E_ADMIN_EMAIL)
  );
}

export function isAdminEnabled(value: unknown): boolean {
  return value === true || value === "true";
}
