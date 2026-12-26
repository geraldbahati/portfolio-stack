const webUrl = process.env.WEB_URL ?? process.argv[2];
const serverUrl = process.env.SERVER_URL ?? process.argv[3];

if (!webUrl || !serverUrl) {
  console.error(
    "Usage: bun run verify:deployment -- https://staging.example.com https://api.staging.example.com [https://admin.staging.example.com] [https://doors.staging.example.com]",
  );
  process.exit(1);
}

const webOrigin = new URL(webUrl).origin;
const serverOrigin = new URL(serverUrl).origin;
const adminOrigin = new URL(process.argv[4] ?? webUrl).origin;
const doorsOrigin = process.argv[5] && new URL(process.argv[5]).origin;
const failures: string[] = [];

if (
  [webOrigin, serverOrigin, adminOrigin, doorsOrigin].some(
    (origin) => origin && !origin.startsWith("https:"),
  )
) {
  console.error("Production verification requires HTTPS origins.");
  process.exit(1);
}

function check(condition: boolean, message: string) {
  if (condition) {
    console.log(`PASS ${message}`);
  } else {
    failures.push(message);
    console.error(`FAIL ${message}`);
  }
}

async function fetchChecked(url: string, init?: RequestInit) {
  try {
    return await fetch(url, init);
  } catch (error) {
    failures.push(`${url} was unreachable: ${String(error)}`);
    return null;
  }
}

async function checkPage(url: string) {
  const response = await fetchChecked(url);
  if (!response) return null;
  check(response.ok, `${url} returns a successful response`);
  check(Boolean(response.headers.get("content-security-policy")), `${url} has a CSP`);
  check(Boolean(response.headers.get("cache-control")), `${url} has an explicit cache policy`);
  check(
    response.headers.get("x-content-type-options") === "nosniff",
    `${url} prevents MIME sniffing`,
  );
  check(Boolean(response.headers.get("referrer-policy")), `${url} has a referrer policy`);
  check(Boolean(response.headers.get("permissions-policy")), `${url} has a permissions policy`);
  check(
    response.headers.get("strict-transport-security")?.includes("max-age=") === true,
    `${url} enforces HTTPS with HSTS`,
  );
  return response;
}

for (const path of ["/", "/projects", "/contact", "/privacy", "/imprint"]) {
  await checkPage(new URL(path, webOrigin).href);
}

const robots = await fetchChecked(new URL("/robots.txt", webOrigin).href);
if (robots) {
  const body = await robots.text();
  check(robots.ok, "/robots.txt is available");
  check(body.includes("Disallow: /admin"), "/robots.txt excludes the admin surface");
  check(body.includes("/sitemap.xml"), "/robots.txt names the sitemap");
}

const manifest = await fetchChecked(new URL("/manifest.webmanifest", webOrigin).href);
if (manifest) {
  check(manifest.ok, "/manifest.webmanifest is available");
}

if (doorsOrigin) {
  const at = (path: string) => new URL(path, doorsOrigin).href;
  const front = await (await checkPage(at("/")))?.text();
  for (const path of ["/doors", "/projects", "/experience", "/contact"]) {
    await checkPage(at(path));
  }

  const files = front?.match(/(?<=(?:src|href)=")\/_astro\/[^"]+/g) ?? [];
  check(
    files.some((path) => path.endsWith(".js")),
    "the 3D site names its script",
  );
  for (const path of files) {
    const file = await fetchChecked(at(path));
    if (!file) continue;
    check(file.ok, `${path} is available`);
    check(
      file.headers.get("cache-control")?.includes("immutable") === true,
      `${path} may be kept by browsers`,
    );
  }

  const sitemap = await fetchChecked(at("/sitemap.xml"));
  if (sitemap) {
    check(sitemap.ok, "the 3D site has a sitemap");
    check((await sitemap.text()).includes(at("/projects/")), "that sitemap lists the projects");
  }

  const legal = await fetchChecked(at("/privacy"), { redirect: "manual" });
  if (legal) {
    check(
      legal.headers.get("location") === new URL("/privacy", webOrigin).href,
      "the 3D site leads to the privacy policy",
    );
  }

  for (const path of ["/monitoring", "/visit"]) {
    const response = await fetchChecked(at(path), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    // It answers 503 as long as it has nowhere to send a report.
    if (response) check(response.status === 400, `${path} is on, and refuses an empty report`);
  }
}

const admin = await fetchChecked(new URL("/admin", adminOrigin).href, { redirect: "manual" });
if (admin) {
  check(admin.status === 302, "anonymous /admin requests redirect on the server");
  check(
    admin.headers.get("location")?.startsWith("/login?returnTo=") === true,
    "the admin redirect preserves a safe return path",
  );
  check(
    admin.headers.get("x-robots-tag")?.includes("noindex") === true,
    "private responses send X-Robots-Tag: noindex",
  );
}

const serverHealth = await fetchChecked(serverOrigin);
if (serverHealth) {
  check(serverHealth.ok, "the API Worker health endpoint is available");
  check((await serverHealth.text()) === "OK", "the API Worker returns the expected health body");
  check(
    serverHealth.headers.get("x-content-type-options") === "nosniff",
    "the API Worker prevents MIME sniffing",
  );
  check(
    serverHealth.headers.get("strict-transport-security")?.includes("max-age=") === true,
    "the API Worker enforces HTTPS with HSTS",
  );
}

const apiReference = await fetchChecked(new URL("/api-reference", serverOrigin).href);
if (apiReference) {
  check(apiReference.status === 404, "the API reference is not mounted in production");
}

for (const origin of new Set([webOrigin, adminOrigin])) {
  const cors = await fetchChecked(new URL("/api/auth/get-session", serverOrigin).href, {
    method: "OPTIONS",
    headers: {
      Origin: origin,
      "Access-Control-Request-Method": "GET",
    },
  });
  if (cors) {
    check(cors.headers.get("access-control-allow-origin") === origin, `CORS allows ${origin}`);
    check(
      cors.headers.get("access-control-allow-credentials") === "true",
      `credentialed auth requests are enabled for ${origin}`,
    );
  }
}

const hostileCors = await fetchChecked(new URL("/api/auth/get-session", serverOrigin).href, {
  method: "OPTIONS",
  headers: {
    Origin: "https://attacker.invalid",
    "Access-Control-Request-Method": "GET",
  },
});
if (hostileCors) {
  check(
    hostileCors.headers.get("access-control-allow-origin") === null,
    "CORS does not reflect an untrusted origin",
  );
}

const adminSession = await fetchChecked(new URL("/internal/admin-session", serverOrigin).href);
if (adminSession) {
  check(adminSession.status === 401, "the anonymous admin session endpoint is unauthorized");
  check(
    adminSession.headers.get("cache-control")?.includes("no-store") === true,
    "anonymous admin API responses are not cached",
  );
  check(
    adminSession.headers.get("x-robots-tag")?.includes("noindex") === true,
    "anonymous admin API responses are not indexed",
  );
}

for (const path of ["/internal/seed-admin", "/internal/seed-projects"]) {
  const response = await fetchChecked(new URL(path, serverOrigin).href, { method: "POST" });
  if (response) check(response.status === 404, `${path} is disabled after bootstrap`);
}

const publicSettings = await fetchChecked(new URL("/rpc/settings/getPublic", serverOrigin).href, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: "{}",
});
if (publicSettings) check(publicSettings.ok, "the public settings RPC is available");

const privateOverview = await fetchChecked(new URL("/rpc/admin/overview", serverOrigin).href, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: "{}",
});
if (privateOverview) {
  check(
    privateOverview.status === 401 || privateOverview.status === 403,
    "the admin RPC rejects anonymous callers",
  );
}

if (failures.length > 0) {
  console.error(`\nDeployment verification failed (${failures.length} checks).`);
  process.exit(1);
}

console.log("\nDeployment verification passed.");
