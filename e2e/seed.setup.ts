import { expect, test as setup } from "@playwright/test";

import { adminCredentials, E2E_SEED_SECRET, e2eApiUrl } from "./support";

setup("fill the empty database", async ({ request }) => {
  const headers = { "x-seed-secret": E2E_SEED_SECRET };
  const admin = await request.post(`${e2eApiUrl()}/internal/seed-admin`, {
    headers,
    data: { ...adminCredentials(), name: "E2E Admin" },
  });
  expect([200, 201]).toContain(admin.status());

  const projects = await request.post(`${e2eApiUrl()}/internal/seed-projects`, { headers });
  expect(projects.status()).toBe(200);
});
