import { z } from "zod";

/**
 * Bindings are left out: they are not attached when Cloudflare runs the module at upload. Strength
 * rules live in the production preflight.
 */
const requiredValues = z.object({
  BETTER_AUTH_SECRET: z.string().min(1),
  BETTER_AUTH_URL: z.url(),
  CORS_ORIGIN: z.string().min(1),
  ENVIRONMENT: z.enum(["development", "test", "production"]),
});

export function describeEnvFailure(source: Record<string, unknown>): string | null {
  const result = requiredValues.safeParse(source);
  if (result.success) return null;

  return result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
}
