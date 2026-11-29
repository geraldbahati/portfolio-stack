import {
  type ContactFormValues,
  type ContactSubmitInput,
  contactFormSchema,
  flattenContactErrors,
} from "@portfolio-stack/api/contact";

import { orpc } from "../../lib/data/orpc";

export function readContactForm(data: FormData): Record<string, unknown> {
  return {
    name: String(data.get("name") ?? ""),
    email: String(data.get("email") ?? ""),
    message: String(data.get("message") ?? ""),
    privacyConsent: data.get("privacyConsent") === "true",
    honeypot: String(data.get("honeypot") ?? ""),
  };
}

export function validateContactForm(raw: Record<string, unknown>) {
  const parsed = contactFormSchema.safeParse(raw);
  if (parsed.success) {
    return { ok: true as const, data: parsed.data };
  }
  return { ok: false as const, errors: flattenContactErrors(parsed.error) };
}

export function submitContactForm(data: ContactSubmitInput) {
  return orpc.contact.submit(data);
}

export type { ContactFormValues };
