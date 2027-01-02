import { installBrowserErrorReporter } from "@portfolio-stack/analytics/error-tracking/browser";

import { DoorsApp } from "./app";
import { download } from "./engine/assets";
import type { ContactLink, Film, SpaceFactory, SpaceId } from "./engine/types";
import { Hud } from "./hud";
import { recallFound } from "./lib/memory";
import { roomAt } from "./lib/rooms";
import { report } from "./lib/trouble";
import { Visit } from "./lib/visit";
import type { Outcome } from "./lib/visit-report";
import { FILES } from "./spaces/sets";
import { createThreshold } from "./spaces/threshold";

const LOST_FOR_GOOD_MS = 5000;

const world = document.querySelector("#world") as HTMLElement;
const canvas = world.querySelector("canvas") as HTMLCanvasElement;

const drawn = () =>
  Promise.all(
    (world.querySelector(".sketch") as SVGElement)
      .getAnimations({ subtree: true })
      .map(({ finished }) => finished),
  );

const spaceInUrl = () => roomAt(location.pathname)?.id ?? "threshold";

const factories: Record<SpaceId, () => Promise<SpaceFactory>> = {
  threshold: async () => createThreshold,
  hallway: () => import("./spaces/hallway").then((module) => module.createHallway),
  cinema: () => import("./spaces/cinema").then((module) => module.createCinema),
  port: () => import("./spaces/port").then((module) => module.createPort),
  street: () => import("./spaces/street").then((module) => module.createStreet),
};

/** Nearest door first. */
const PRELOAD_ORDER: SpaceId[] = ["hallway", "cinema", "port", "street", "threshold"];
/** With data saver on, rooms only load when they are entered. */
const PRELOADED = navigator.connection?.saveData ? PRELOAD_ORDER.slice(0, 1) : PRELOAD_ORDER;

/** Downloads rooms one at a time, so the next door never competes for bandwidth. */
async function fetchAhead() {
  for (const id of PRELOADED) {
    await Promise.allSettled([factories[id](), ...FILES[id].map(download)]);
  }
}

/** Reads the content at the end of the page, which may still be loading. */
async function readContent(): Promise<{ films: Film[]; contacts: ContactLink[] }> {
  if (document.readyState === "loading") {
    await new Promise((parsed) => document.addEventListener("DOMContentLoaded", parsed));
  }
  const content = document.querySelector("#content")?.textContent;
  return content ? JSON.parse(content) : { films: [], contacts: [] };
}

const content = readContent();
const visit = new Visit(content);

if (import.meta.env.PROD) {
  installBrowserErrorReporter({ endpoint: "/monitoring" });
  // Do not count automated browsers.
  if (!navigator.webdriver) visit.reportTo("/visit");
}

async function open() {
  const hud = new Hud(world);
  const app = new DoorsApp({
    canvas,
    surface: world,
    films: content.then(({ films }) => films),
    contacts: content.then(({ contacts }) => contacts),
    hud,
    found: recallFound(),
    factories,
    visit,
  });
  hud.connect(app);

  const start = spaceInUrl();
  void Promise.allSettled(FILES[start].map(download)).then(fetchAhead);
  await app.load(start);
  if (start === "threshold") await drawn();
  await app.start(start);
  if (import.meta.env.DEV) Object.assign(window, { doors: app });
  world.classList.add("open");
  visit.opened(() => app.pace);

  window.addEventListener("popstate", () => void app.travel(spaceInUrl()));
  for (const id of PRELOADED) await app.load(id).catch((error) => report(error, `load ${id}`));
}

const showWords = (only: boolean) => document.documentElement.classList.toggle("plain-only", only);

function giveUp(outcome: Outcome) {
  showWords(true);
  visit.became(outcome);
}

// Phones drop the WebGL context when memory runs low, and usually restore it.
let givingUp = 0;
canvas.addEventListener("webglcontextlost", () => {
  givingUp = window.setTimeout(giveUp, LOST_FOR_GOOD_MS, "graphics_lost");
});
canvas.addEventListener("webglcontextrestored", () => {
  clearTimeout(givingUp);
  showWords(false);
});

const supported = document.createElement("canvas").getContext("webgl2") !== null;
if (supported) {
  open().catch((error) => {
    giveUp("failed");
    report(error, "open");
  });
} else {
  giveUp("no_webgl");
}
