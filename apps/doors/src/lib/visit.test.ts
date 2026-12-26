// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ContactLink, Film } from "../engine/types";
import { Visit } from "./visit";
import { readVisit } from "./visit-report";

const LINKEDIN = "https://www.linkedin.com/in/someone";
const SHOP = "https://shop.example.com";
const content = Promise.resolve({
  contacts: [{ id: "linkedin", href: LINKEDIN }] as ContactLink[],
  films: [{ live: SHOP, page: { path: "/projects/shop" } }] as Film[],
});
const pace = () => ({ fps: 60, sharpness: 1 });

const sendBeacon = vi.fn<(endpoint: string, report: Blob) => boolean>();
const reports = () =>
  Promise.all(sendBeacon.mock.calls.map(async ([, report]) => JSON.parse(await report.text())));

function look(where: "away" | "back") {
  vi.spyOn(document, "hidden", "get").mockReturnValue(where === "away");
  document.dispatchEvent(new Event("visibilitychange"));
}

async function start() {
  const visit = new Visit(content);
  visit.reportTo("/visit");
  await content;
  return visit;
}

describe("a visit", () => {
  beforeEach(() => {
    sendBeacon.mockReset();
    Object.assign(navigator, { sendBeacon });
    look("back");
  });

  it("is reported when the page goes out of sight, and afterwards only what is new", async () => {
    const visit = await start();
    visit.enter("threshold");
    visit.opened(pace);
    visit.enter("street");
    visit.follow(LINKEDIN);
    visit.follow("https://example.com/nothing-we-count");
    look("away");
    look("back");
    look("away");
    look("back");
    visit.enter("threshold");
    visit.enter("cinema");
    visit.follow(SHOP);
    look("away");

    const sent = await reports();
    expect(sent).toEqual([
      {
        outcome: "opened",
        opened_ms: expect.any(Number),
        touch: false,
        rooms: ["/", "/contact"],
        links: ["contact:linkedin"],
        ...pace(),
      },
      { continued: true, rooms: ["/projects"], links: ["project:shop"], ...pace() },
    ]);
    expect(sent.map(readVisit)).toEqual(sent);
  });

  it("does not time a door that has opened behind another tab", async () => {
    const visit = await start();
    look("away");
    look("back");
    visit.opened(pace);
    look("away");

    expect(await reports()).toEqual([
      { outcome: "left_early", touch: false },
      { continued: true, outcome: "opened", ...pace() },
    ]);
  });
});

describe("a report from anywhere", () => {
  it.each([
    ["nothing to say", {}],
    ["an unknown field", { outcome: "opened", email: "someone@example.com" }],
    ["a room that does not exist", { outcome: "opened", rooms: ["/admin"] }],
    ["free text for a link", { outcome: "opened", links: ["contact:write to me"] }],
  ])("is refused with %s", (_, input) => {
    expect(readVisit(input)).toBeNull();
  });
});
