import { describe, expect, it, vi } from "vitest";
import { validateContactForm } from "./form-state";

vi.mock("../../lib/data/orpc", () => ({ orpc: {} }));

describe("validateContactForm", () => {
  it("rejects an incomplete inquiry", () => {
    const result = validateContactForm({
      name: "G",
      email: "bad",
      message: "short",
      privacyConsent: false,
      honeypot: "",
    });
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors.name).toBeTruthy();
    expect(result.errors.email).toBeTruthy();
    expect(result.errors.message).toBeTruthy();
    expect(result.errors.privacyConsent).toBeTruthy();
  });

  it("accepts a complete inquiry", () => {
    const result = validateContactForm({
      name: "Ada",
      email: "ada@example.com",
      message: "Need an M-Pesa checkout on Cloudflare.",
      privacyConsent: true,
      honeypot: "",
    });
    expect(result.ok).toBe(true);
  });
});
