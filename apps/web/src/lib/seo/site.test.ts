import { describe, expect, it } from "vitest";

import { canonicalRedirectFor } from "./site";

describe("canonicalRedirectFor", () => {
  it("redirects the bare apex to the canonical host", () => {
    expect(canonicalRedirectFor(new URL("https://geraldbahati.dev/"))).toBe(
      "https://www.geraldbahati.dev/",
    );
  });

  it("preserves the path and query of a deep link", () => {
    expect(
      canonicalRedirectFor(new URL("https://geraldbahati.dev/projects/webline-store?ref=cv")),
    ).toBe("https://www.geraldbahati.dev/projects/webline-store?ref=cv");
  });

  it("leaves requests on the canonical host alone", () => {
    expect(canonicalRedirectFor(new URL("https://www.geraldbahati.dev/projects"))).toBeNull();
  });

  it("redirects the legacy privacy-policy URL to the current privacy page", () => {
    expect(
      canonicalRedirectFor(new URL("https://www.geraldbahati.dev/privacy-policy?source=footer")),
    ).toBe("https://www.geraldbahati.dev/privacy?source=footer");
  });

  it("collapses the legacy path and apex alias into one redirect", () => {
    expect(canonicalRedirectFor(new URL("https://geraldbahati.dev/privacy-policy"))).toBe(
      "https://www.geraldbahati.dev/privacy",
    );
  });

  it("leaves development and preview hosts alone", () => {
    expect(canonicalRedirectFor(new URL("http://localhost:4321/"))).toBeNull();
    expect(canonicalRedirectFor(new URL("http://localhost:4421/contact"))).toBeNull();
    expect(canonicalRedirectFor(new URL("http://localhost:4321/privacy-policy"))).toBeNull();
    expect(
      canonicalRedirectFor(new URL("https://portfolio-stack-web-production.workers.dev/")),
    ).toBeNull();
  });
});
