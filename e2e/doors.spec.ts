import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

/** Without a graphics card a room takes a while to appear. */
const DRAWN = { timeout: 60_000 };
const SCRIPT = /\/_astro\/_\.\.\.room_[^/]+\.js$/;
const MODEL = /\/([a-z]+)\.model\.[^/]+\.gz$/;

const ROOMS = [
  { door: "Contact", path: "/contact", room: "street" },
  { door: "Projects", path: "/projects", room: "cinema" },
  { door: "Experience", path: "/experience", room: "port" },
] as const;

const standIn = (page: Page, room: string) =>
  expect(page.locator(`#world.open[data-space=${room}]:not(.passing)`)).toBeVisible(DRAWN);

const openDoor = (page: Page, door: string) =>
  page.getByRole("navigation", { name: "Doors" }).getByRole("link", { name: door }).click();

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations, page.url()).toEqual([]);
}

test.describe("3D portfolio", () => {
  test.beforeEach(async ({ page }) => {
    // Cloudflare Stream has the films, and its bad days are no concern of these tests.
    await page.route(/\/stills\/|cloudflarestream\.com/, (route) => route.abort());
    // The real site must not count a test as a visit, or hear about the missing films.
    await page.route(/\/(?:monitoring|visit|cdn-cgi\/rum)$/, (route) =>
      route.fulfill({ status: 202 }),
    );
  });

  test("every door leads into its room", async ({ page }) => {
    const problems = new Set<string>();
    page.on("pageerror", ({ message }) => problems.add(message));
    page.on("console", (message) => {
      // A room whose shaders are broken opens all the same, with parts of it missing.
      if (message.text().startsWith("WebGL:")) problems.add(message.text());
    });

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await standIn(page, "threshold");
    for (const { door, path, room } of ROOMS) {
      await openDoor(page, door);
      await standIn(page, room);
      await expect(page).toHaveURL(path);
      await expectAccessible(page);
    }

    expect([...problems]).toEqual([]);
  });

  test("the words take over when the script cannot be loaded", async ({ page }) => {
    await page.route(SCRIPT, (route) => route.abort());
    await page.goto("/contact", { waitUntil: "domcontentloaded" });

    await expect(page.locator("#world")).toBeHidden();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Contact Gerald Bahati");
    await expect(page.locator('a[href^="mailto:"]')).toBeVisible();
  });

  test("visitors who save data only download the rooms they enter", async ({ page }) => {
    const models = new Set<string>();
    page.on("request", (request) => {
      const [, name] = MODEL.exec(request.url()) ?? [];
      if (name) models.add(name);
    });
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "connection", { get: () => ({ saveData: true }) });
    });

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await standIn(page, "threshold");
    await openDoor(page, "Contact");
    await standIn(page, "street");

    expect([...models].sort()).toEqual(["bug", "hallway", "street", "threshold"]);
  });

  test("a visit is reported when the page goes out of sight", async ({ page }) => {
    // A browser that a program drives reports nothing.
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false });
    });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await standIn(page, "threshold");

    const report = page.waitForRequest("**/visit", { timeout: 5_000 });
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect((await report).postDataJSON()).toMatchObject({ outcome: "opened", rooms: ["/"] });
  });

  test("every page in the sitemap can be read without the drawing", async ({ page }) => {
    await page.route(SCRIPT, (route) => route.abort());
    const sitemap = await page.request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    const addresses = (await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g);
    const paths = [...addresses].map(([, address]) => new URL(address as string).pathname);
    expect(paths).toEqual(expect.arrayContaining(["/", ...ROOMS.map(({ path }) => path)]));
    expect(paths).toContainEqual(expect.stringMatching(/^\/projects\/./));

    for (const path of paths) {
      const response = await page.goto(path, { waitUntil: "domcontentloaded" });
      expect(response?.status(), path).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        new RegExp(`//[^/]+${path}$`),
      );
      await expectAccessible(page);
    }
  });
});
