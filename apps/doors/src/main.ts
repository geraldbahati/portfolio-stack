import { DoorsApp } from "./app";
import { download } from "./engine/assets";
import type { ContactLink, Film, SpaceFactory, SpaceId } from "./engine/types";
import { Hud } from "./hud";
import { recallFound } from "./lib/memory";
import { roomAt } from "./lib/rooms";
import { FILES } from "./spaces/sets";
import { createThreshold } from "./spaces/threshold";

const LOST_FOR_GOOD_MS = 5000;

const world = document.querySelector("#world") as HTMLElement;
const canvas = world.querySelector("canvas") as HTMLCanvasElement;

/** Waits until the pen has set down its last line. */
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

/** Rooms load behind the visitor's back, nearest door first. */
const ORDER: SpaceId[] = ["hallway", "cinema", "port", "street", "threshold"];

/**
 * Downloads all rooms while the first ones are being built. One after the other, so that the next
 * door never has to share the line with those behind it.
 */
async function fetchAhead() {
  for (const id of ORDER) {
    await Promise.allSettled([factories[id](), ...FILES[id].map(download)]);
  }
}

/** What there is to show. It stands at the end of the page, which may still be on its way. */
async function readContent(): Promise<{ films: Film[]; contacts: ContactLink[] }> {
  if (document.readyState === "loading") {
    await new Promise((parsed) => document.addEventListener("DOMContentLoaded", parsed));
  }
  const content = document.querySelector("#content")?.textContent;
  return content ? JSON.parse(content) : { films: [], contacts: [] };
}

async function open() {
  const content = readContent();
  const hud = new Hud(world);
  const app = new DoorsApp({
    canvas,
    surface: world,
    films: content.then(({ films }) => films),
    contacts: content.then(({ contacts }) => contacts),
    hud,
    found: recallFound(),
    factories,
  });
  hud.connect(app);

  const start = spaceInUrl();
  void Promise.allSettled(FILES[start].map(download)).then(fetchAhead);
  await app.load(start);
  if (start === "threshold") await drawn();
  await app.start(start);
  if (import.meta.env.DEV) Object.assign(window, { doors: app });
  world.classList.add("open");

  window.addEventListener("popstate", () => void app.travel(spaceInUrl()));
  for (const id of ORDER) await app.load(id).catch((error) => console.error(error));
}

const showWords = (only: boolean) => document.documentElement.classList.toggle("plain-only", only);

// Phones take the graphics away when memory runs low, and nearly always give them back.
let givingUp = 0;
canvas.addEventListener("webglcontextlost", () => {
  givingUp = window.setTimeout(showWords, LOST_FOR_GOOD_MS, true);
});
canvas.addEventListener("webglcontextrestored", () => {
  clearTimeout(givingUp);
  showWords(false);
});

const supported = document.createElement("canvas").getContext("webgl2") !== null;
if (supported) {
  open().catch((error) => {
    showWords(true);
    console.error(error);
  });
} else {
  showWords(true);
}
