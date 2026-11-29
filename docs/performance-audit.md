# Performance audit — 4 October 2026

Scope: improve performance while preserving the current appearance, content, animations, and interactions. This is an audit; application code was not changed.

Reviewed the public Astro layout, home/projects/contact/case-study pages, image generation and sizing, browser scripts, video lifecycle, public-data caching, and published-project database reads. Authenticated admin pages were not profiled.

## Evidence and limits

- `bun run --cwd apps/web build` passed using the deployment-free production configuration.
- Bundle sizes below were measured from that build with Node's `gzipSync`. They are compressed-size estimates, not observed network transfers or all-page totals.
- A local Chromium fixture reproduced the project's lazy-picture / video-poster structure: all six offscreen video posters requested immediately; none of the six offscreen lazy picture images requested. No external requests were made by this fixture.
- Production navigation timed out. No reliable production TTFB, LCP, CLS, INP, cache-hit rate, or Lighthouse score was obtained. No percentage speedup is claimed.
- Analytics files were being edited concurrently during the audit. Bundle figures describe the successful build snapshot and should be refreshed after that work lands.

| Asset | Raw KiB | Gzip KiB | Loading behavior in inspected code |
| --- | ---: | ---: | --- |
| HLS player | 561.5 | 173.5 | Dynamic import when video activates; native HLS bypasses it |
| PostHog | 241.1 | 79.1 | Dynamic import after consent; scheduled at idle for returning consented visitors |
| Sentry browser SDK | 140.9 | 46.9 | Dynamic import at idle or on an early error, when configured |
| Contact page entry | 84.4 | 25.0 | Static page script, including validation and API transport |

Home hero AVIF variants are already small: 480px = 3,360 bytes; 768px = 5,435 bytes; 1792px = 19,416 bytes. Reducing the original hero source is not a leading opportunity because visitors receive generated variants.

## 1. High priority: avoid eager, overlapping video-poster requests

Evidence: `apps/web/src/components/project-card/ProjectCard.astro:85` renders a responsive picture, and line 108 also sets a native video poster. `apps/web/src/lib/project-media/poster.ts:42` builds picture thumbnails at `time=1s`; line 50 builds another native thumbnail at a fixed width of 800 with a different URL. The native poster is emitted for every playable card, before the visibility observers activate video.

`preload="none"` is insufficient to defer the native poster, as confirmed by the local browser fixture. The picture's lazy loading therefore does not defer all card artwork. Once a card approaches view, its selected picture variant can add another thumbnail request. This matters most on the homepage, where cards sit well below the hero.

Recommended change: use the responsive picture as the initial poster, and defer any required native poster until video activation. Preserve the existing poster-to-video transition and failed-playback fallback. Align thumbnail time and selected URL wherever both representations remain necessary.

Expected benefit: fewer initial requests and less competition for the hero and font. Actual bytes saved depend on the project count and thumbnail responses.

Validation: on a cold mobile load, verify no offscreen native posters request; scroll to the gallery and verify the same artwork, autoplay, pause/freeze behavior, and error fallback in Chromium and a native-HLS browser.

## 2. High priority: overlap independent public-data reads

Evidence: `apps/web/src/pages/index.astro:18`, `pages/projects.astro`, and `pages/projects/[slug].astro` await project data before rendering `SiteLayout`. `apps/web/src/layouts/SiteLayout.astro:90` then awaits site settings. On a cold isolate or expired data cache, those independent API round trips are serial. Project reads have a 4,000ms bound; settings have a 500ms bound.

Recommended change: start project and settings reads together and pass the resolved settings to the layout. Keep a layout fallback for pages that do not preload settings. Preserve existing outage and default-settings behavior.

Expected benefit: the cold path changes from approximately project latency plus settings latency to the slower of the two, plus rendering. Warm-cache requests will benefit much less. This does not remove the project-data dependency or guarantee a 500ms saving.

Validation: use delayed API fixtures to demonstrate overlapping reads; verify successful output, project failures, and settings timeout/default behavior.

## 3. High priority for fallback browsers: stop redundant hero scroll work

Evidence: `apps/web/src/features/hero-bio/fallback.ts:20` queries four elements, the character-count container, and every character on each update. It reparses character indexes and writes all character opacities. Line 76 keeps the scroll listener active throughout the page, including after hero progress has reached 1. There is no unchanged-progress guard.

This path only runs when CSS scroll timelines are unavailable and reduced motion is off; browsers using the native CSS path already avoid this work.

Recommended change: resolve elements and character indexes once; skip unchanged progress; cache geometry with appropriate resize invalidation; use visibility to suspend work while retaining the correct end state and behavior when scrolling back.

Expected benefit: less main-thread work during long-page scrolling, especially on slower devices using the fallback. The exact character reveal, scale, and timing can stay unchanged.

Validation: exercise the fallback explicitly, compare visual states at fixed scroll positions, resize the viewport, and scroll both directions. Measure scripting/style time with CPU throttling.

## 4. Medium priority: split contact validation and transport from visual boot

Evidence: `apps/web/src/features/contact-page/enhance.ts:8` statically imports the oRPC client; line 11 imports form validation. `form-state.ts` reaches the shared Zod schema. The resulting contact entry is 86,446 bytes raw / 25,564 bytes gzip and includes both Zod and transport code even when the visitor only reads the page.

Recommended change: retain lightweight form listeners and visual behavior upfront, then load validation and transport on first form focus/input. Share one import promise and await it on submission so fast submit, keyboard use, and import failures are handled. Preserve server validation and the current field-error copy.

Expected benefit: smaller initial contact-page JavaScript and deferred parsing for visitors who do not use the form. First interaction may trigger a download, so warm it on focus rather than waiting solely for submit.

Validation: compare initial script bytes, then test immediate submission, keyboard submission, invalid input, failed chunk loading, Turnstile, and existing success/error behavior.

## 5. Medium priority: match service-photo sizes to the rendered photo

Evidence: the `service` preset in `apps/web/src/lib/images/image-presets.ts` advertises up to 500 CSS px on mobile and 600px on desktop. `apps/web/src/features/info/info.css` caps the inner photo at 320px on mobile and 450px on desktop. The enclosing panel and its blurred backdrop are larger than the photo, but they have separate image elements/presets.

Recommended change: give the inner photo a sizes expression based on its own dimensions and container padding. Keep the backdrop's existing small variant and preserve the maximum resolution needed at supported device pixel ratios.

Expected benefit: some viewport/DPR combinations can choose a smaller existing variant without changing the rendered size. For example, at desktop DPR 1, an advertised 600px selects the 720px variant, while a correctly advertised 450px can select 520px. Other combinations already select the same variant, so savings are conditional.

Validation: compare `currentSrc` and rendered dimensions at mobile, short desktop, and wide desktop sizes with DPR 1 and 2; inspect photo sharpness.

## 6. Medium priority: coalesce grid-pointer geometry reads

Evidence: `apps/web/src/lib/motion/grid-pattern.ts:190` calls `applyPointer` for every pointer event. Line 142 reads `getBoundingClientRect` each time. SVG trail painting is scheduled with requestAnimationFrame, but pointer sampling and geometry reads are not. Visibility already detaches listeners when the grid is offscreen.

Recommended change: record the latest pointer sample and process it once per animation frame. Reuse geometry until scroll/resize invalidates it, or read it once in that frame. Keep the current trail duration, density, and blocked-target behavior; verify that sampling does not make fast movement visibly sparse.

Expected benefit: less repeated main-thread work with high-frequency mouse/trackpad input. This is a desktop-pointer opportunity, not a major mobile loading fix.

## Measurements to resolve before broader changes

1. **Verify public HTML caching.** Middleware emits cache headers, and data has an isolate-local memo, but the inspected source does not establish a shared public HTML cache or the production cache-hit rate. Headers alone are not evidence of a hit. Check repeat requests, cache diagnostics, and Worker invocations before prioritizing infrastructure changes. Exclude private routes and outage responses from any shared cache.
2. **Compare CSS delivery strategies.** `apps/web/astro.config.mjs:22` forces all styles inline. This can help first paint, but repeats common CSS in each document and prevents independent browser reuse of that CSS. Measure compressed HTML, first paint, and repeat navigation before changing the setting; external CSS introduces another loading dependency.
3. **Profile nearby video buffering.** `media.ts:116` buffers nearby players, while `hls.ts:36` starts HLS loading automatically. The activation queue serializes source attachment, not completion of subsequent buffering. Measure segment bytes and active decoders before tuning proximity/buffer limits. Preserve immediate visible playback and transitions; the existing short buffers and offscreen stop/pause handling are useful.
4. **Review expiry latency.** `public-cache.ts` reuses stale success after a failed refresh, but an expired entry waits for refresh first. If measured refresh latency is significant, consider serving bounded stale data while refreshing in the background, using the Worker lifetime mechanism and an explicit publication-freshness policy. This is a freshness tradeoff, not a free speedup.

## Existing strengths to preserve

- Astro server-rendered markup and small ordinary feature scripts.
- Prebuilt AVIF/WebP image ladders, explicit image dimensions, responsive preloads, and immutable static-asset headers.
- Deferred hidden-menu artwork.
- Consent-gated, dynamically imported analytics and delayed browser error tracking.
- Native HLS preference, dynamically imported HLS.js, short buffers, visibility-based loading, and hidden-tab/reduced-motion playback controls.
- Near-section scroll listeners, animation-frame scheduling, and change thresholds in the service/gallery controllers.
- Content visibility on project-index items and gallery rows.
- Public-data in-flight deduplication, bounded cache retention, and stale-on-error handling.
- Indexed published-project reads, joined one-to-one detail data, and batched remaining case-study queries.

## Suggested implementation order

Fix poster loading, overlap public-data reads, and optimize the hero fallback first. Then split the contact entry and correct service-photo sizing. Coalesce grid events after profiling desktop input. Resolve production cache behavior and CSS delivery with measurements before changing either.

Capture a cold and warm mobile/desktop baseline for home, projects, one video case study, and contact; include rejected/accepted analytics consent and forced scroll fallback. Compare network requests, bytes, long tasks, layout shifts, loading milestones, and screenshots at the same viewport and animation state. Verify mobile behavior on a real device before claiming a user-visible speedup.
