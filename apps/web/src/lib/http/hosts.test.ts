import { describe, expect, it } from "vitest";

import { hostRedirectFor } from "./hosts";

const hostnames = { pages: "og.geraldbahati.dev", dashboard: "admin.geraldbahati.dev" };
const redirect = (url: string) => hostRedirectFor(new URL(url), hostnames);

describe("hostRedirectFor", () => {
  it("opens the dashboard at the root of its hostname", () => {
    expect(redirect("https://admin.geraldbahati.dev/")).toBe(
      "https://admin.geraldbahati.dev/admin",
    );
  });

  it.each(["/admin", "/admin/messages/42?view=inbox", "/login?returnTo=%2Fadmin"])(
    "sends %s from the pages to the dashboard",
    (path) => {
      expect(redirect(`https://og.geraldbahati.dev${path}`)).toBe(
        `https://admin.geraldbahati.dev${path}`,
      );
      expect(redirect(`https://admin.geraldbahati.dev${path}`)).toBeNull();
    },
  );

  it.each(["/contact", "/projects/webline-store?ref=cv", "/privacy"])(
    "sends %s from the dashboard to the main address",
    (path) => {
      expect(redirect(`https://admin.geraldbahati.dev${path}`)).toBe(
        `https://www.geraldbahati.dev${path}`,
      );
      expect(redirect(`https://og.geraldbahati.dev${path}`)).toBeNull();
    },
  );

  it("answers what both of them need at either hostname", () => {
    for (const path of ["/_image?href=%2F_astro%2Fa.png", "/gbx/i/v0/e/", "/monitoring"]) {
      expect(redirect(`https://admin.geraldbahati.dev${path}`)).toBeNull();
      expect(redirect(`https://og.geraldbahati.dev${path}`)).toBeNull();
    }
  });

  it("leaves other hosts alone, and every host while the dashboard has none of its own", () => {
    expect(redirect("http://localhost:4321/")).toBeNull();
    expect(redirect("http://localhost:4321/admin")).toBeNull();
    expect(
      hostRedirectFor(new URL("https://www.geraldbahati.dev/admin"), {
        pages: "www.geraldbahati.dev",
        dashboard: "",
      }),
    ).toBeNull();
  });
});
