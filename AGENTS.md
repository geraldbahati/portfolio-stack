# portfolio-stack: agent notes

Read by Claude (CLAUDE.md), Codex (AGENTS.md) and Antigravity (GEMINI.md); the other two are symlinks to this file.

## Stack
- Bun monorepo (bun@1.3.13) with turbo. Run tasks from the repo root. In a fresh worktree run `bun install` first.
- apps/web: Astro 7 on Cloudflare Workers, deployed with Alchemy (packages/infra). apps/server: Hono API. packages/*: shared code.
- Shared dependency versions live in the root package.json `catalog`.

## Checks
- Before calling work done: `bun run check` (biome lint + check-types + vitest) and `bun run build`.
- `bun run test:e2e` starts a local Alchemy stage on a fixed port. Leave it to final verification; never run it in parallel with another agent.
- Never run deploy, deploy:production, destroy, db:* or preflight:production: they touch real Cloudflare and database resources.

## UI and UX are frozen
- Performance work must not change what visitors see or feel: layout, styling, copy, animations and their timing, scroll effects, hover/pointer effects, and project-card video behaviour (autoplay on visibility, poster-to-video transition, pause/freeze offscreen and in hidden tabs, reduced-motion handling, playback-failure fallback).
- If an optimisation cannot keep that identical, skip it and say why instead of changing the experience.
- docs/performance-audit.md is the source of truth for what to optimise; its "Existing strengths to preserve" list must stay intact.

## Code quality
- Write clean, idiomatic code that matches the surrounding style. Prefer small, readable changes over clever ones.
- No unnecessary comments: don't narrate what the code does, leave no commented-out code, TODOs or change logs. Comment only a non-obvious why.
- No unnecessary tests: add or update a test only when it guards real behaviour your change could break. Don't write tests that restate the implementation or pad coverage.
- No stray debug output, dead code or unused exports.

## Parallel agents
- Only the dependency agent edits package.json files or bun.lock. If your task needs a new package, stop and say so.
- Stay inside your own worktree and files in your task's scope.
