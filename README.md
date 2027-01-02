# portfolio-stack

The source of [www.geraldbahati.dev](https://www.geraldbahati.dev), a portfolio
you walk through: a front door, a hallway, and three rooms for projects,
experience and contact. The case studies are on the classic site,
[og.geraldbahati.dev](https://og.geraldbahati.dev). Both show the same projects,
edited in one dashboard.

The classic site is a rewrite of
[my earlier portfolio](https://github.com/geraldbahati/my-portfolio), built with
Next.js and Convex between September 2025 and August 2026.

Everything runs on Cloudflare: three Workers, a D1 database, an R2 bucket, KV,
Images and Stream. There is no origin server and no container.

## Architecture

The two sites and the API are separate Workers and are deployed together.

```
  www.geraldbahati.dev        og. and admin.geraldbahati.dev
┌──────────────────────┐      ┌──────────────────────┐
│  3D site (Astro)     │      │  Classic site and    │
│                      │      │  dashboard (Astro)   │
└──────────┬───────────┘      └───────────┬──────────┘
           │       oRPC over HTTP         │
           └──────────────┬───────────────┘
           ┌──────────────▼───────────────┐
           │  API (Hono + oRPC)           │
           │  portfolio-api.…dev          │
           └──────┬───────────────┬───────┘
                  │               │
           ┌──────▼─────┐   ┌─────▼──────┐
           │  D1 (SQL)  │   │  R2 media  │
           └────────────┘   └────────────┘
```

Both sites render on the server and never talk to the database directly. All
data crosses the oRPC boundary, so the API stays the single place where
authorisation is enforced. Admin routes are gated in Astro middleware before
rendering, and every admin procedure checks the allowlist again instead of
trusting that guard.

Images live in R2 behind `media.geraldbahati.dev` and videos in Cloudflare
Stream, both referenced by absolute URL.

The rooms are modelled, lit and baked by the Blender scripts in
`apps/doors/blender`. Their output is committed, so Blender is only needed to
change a room.

## Stack

| Concern | Choice |
| --- | --- |
| Web | Astro (SSR) on Cloudflare Workers |
| 3D | three.js, with rooms baked in Blender |
| API | Hono + oRPC |
| Database | Cloudflare D1 with Drizzle |
| Auth | Better Auth, allowlisted admin |
| Media | R2, Cloudflare Images, Cloudflare Stream |
| Email | Resend, with signed delivery webhooks |
| Infrastructure | Alchemy, in TypeScript |
| Monorepo | Turborepo + Bun workspaces |
| Tests | Vitest (unit), Playwright (end to end) |
| Observability | PostHog errors and analytics, Workers Logs |

## Layout

```
apps/
  doors/       3D site: Astro and three.js
  web/         Classic site: public pages, case studies, admin dashboard
  server/      Hono API Worker: oRPC routers, webhooks, media upload
packages/
  api/         oRPC routers and request/response schemas
  auth/        Better Auth setup and the admin allowlist
  db/          Drizzle schema, migrations, seeds
  media/       R2 helpers and upload validation
  analytics/   PostHog analytics, error tracking, privacy filtering
  env/         Validated environment access
  infra/       Alchemy stack definition
  config/      Shared TypeScript config
```

## Getting started

Requires [Bun](https://bun.sh) and Node 24.

```bash
bun install
```

Copy the `.env.example` in `apps/server` and in `apps/web` to `.env` and fill
them in. The first holds runtime credentials, the second public build values.
Then:

```bash
bun run dev
```

This starts all three Workers, with D1, R2 and KV emulated on disk:

- 3D site: `http://localhost:4322`
- Classic site and dashboard: `http://localhost:4321`
- API: `http://localhost:3000`

## Commands

```bash
bun run check                  # lint, typecheck, unit tests
bun run test:e2e               # Playwright, starts its own dev server
bun run db:generate            # generate a migration from schema changes
bun run preflight:production   # audit production config (prints no secrets)
bun run release:check          # every gate, in order
```

## Deploying

Once a change is on `main` and its checks are green, the
[Deploy workflow](.github/workflows/deploy.yml) checks the production settings
and lists what would change. Nothing goes live before that list is approved. The
live sites are tested right after.

The settings are in the workflow file, and the secrets in the `preview` and
`production` environments of the repository.

Before a release that changes the schema or the data, note the current bookmark
of [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/),
so there is a point to go back to. Alchemy applies pending migrations from
`packages/db/src/migrations` as part of the deployment. Do not run a separate
migration command.

Deploying from a computer works as well, with the settings of the root
[`.env.example`](.env.example) in `.env.production.local`:

```bash
bun run release:check
bun run deploy:production
```

## License

See [LICENSE](LICENSE). The written case studies, photography, and the GB mark
are not covered by it and remain all rights reserved.
