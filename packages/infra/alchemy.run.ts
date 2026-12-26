import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { config } from "dotenv";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";

const operatorEnvPath =
  process.env.PORTFOLIO_ENV === "production" ? "../../.env.production.local" : "./.env";

config({ path: operatorEnvPath });
config({ path: "../../apps/web/.env" });
config({ path: "../../apps/server/.env" });

const optionalString = (name: string, fallback = "") =>
  Config.string(name).pipe(Config.withDefault(fallback));
const optionalRedacted = (name: string) =>
  Config.redacted(name).pipe(Config.withDefault(Redacted.make("")));

const isE2e = process.env.E2E_MODE === "true";
const serverDevPort = isE2e ? 3100 : 3000;
const webDevPort = isE2e ? 4421 : 4321;
const r2BucketName = process.env.R2_BUCKET_NAME ?? "portfolio-media";
const serverDomain = process.env.SERVER_DOMAIN?.trim();
const webDomain = process.env.WEB_DOMAIN?.trim();
const adminDomain = process.env.ADMIN_DOMAIN?.trim();
const doorsDomain = isE2e ? undefined : process.env.DOORS_DOMAIN?.trim();

/** A hostname, and whatever others the same Worker answers. */
function domainWith(name: string, ...others: (string | undefined)[]) {
  const aliases = others
    .flatMap((list) => list?.split(",") ?? [])
    .map((domain) => domain.trim())
    .filter(Boolean);
  return { name, ...(aliases.length > 0 ? { aliases } : {}) };
}

// Latest date supported by the pinned workerd build. Advance this together
// with Alchemy/workerd so local and deployed runtimes stay reproducible.
const WORKERS_COMPATIBILITY_DATE = "2026-07-11";

export const db = Cloudflare.D1.Database("database", {
  migrationsDir: "../../packages/db/src/migrations",
});

// This bucket predates the stack and is shared. Alchemy reconciles CORS and
// lifecycle rules to exactly what is declared, so omitting them deletes the
// live policies. Keep these mirroring the bucket.
export const media = Cloudflare.R2.Bucket("media", {
  name: r2BucketName,
  cors: [
    {
      allowedOrigins: [
        ...new Set([
          "https://geraldbahati.dev",
          "https://www.geraldbahati.dev",
          "http://localhost:3000",
          // The dashboard uploads from wherever it is served.
          ...[webDomain, adminDomain].filter(Boolean).map((domain) => `https://${domain}`),
        ]),
      ],
      allowedMethods: ["GET", "HEAD", "PUT"],
      allowedHeaders: ["*"],
      exposeHeaders: ["ETag"],
      maxAgeSeconds: 3600,
    },
  ],
  lifecycleRules: [
    {
      id: "Default Multipart Abort Rule",
      enabled: true,
      abortMultipartUploadsTransition: {
        condition: { type: "Age", maxAge: 604_800 },
      },
    },
  ],
});

export const server = Cloudflare.Worker("server", {
  main: "../../apps/server/src/index.ts",
  compatibility: {
    date: WORKERS_COMPATIBILITY_DATE,
    flags: ["nodejs_compat"],
  },
  domain: serverDomain || undefined,
  // Keep local workers.dev URLs for development, but expose production only
  // through the canonical custom hostname.
  workersDev: !serverDomain,
  // Resolves audit intents whose outcome was never recorded (apps/server `scheduled`).
  crons: ["*/15 * * * *"],
  observability: {
    enabled: true,
    logs: { enabled: true, invocationLogs: true, headSamplingRate: 1, persist: true },
    traces: { enabled: true, headSamplingRate: 0.1, persist: true },
  },
  env: {
    DB: db,
    MEDIA: media,
    MEDIA_PUBLIC_ORIGIN: optionalString("PUBLIC_MEDIA_ORIGIN", "https://media.geraldbahati.dev"),
    CONTACT_RATE_LIMIT: Cloudflare.RateLimit("CONTACT_RATE_LIMIT", {
      namespaceId: 1001,
      simple: { limit: 10, period: 60 },
    }),
    CORS_ORIGIN: Config.string("CORS_ORIGIN"),
    BETTER_AUTH_SECRET: Config.redacted("BETTER_AUTH_SECRET"),
    BETTER_AUTH_URL: Cloudflare.Worker.URL,
    AUTH_COOKIE_DOMAIN: optionalString("AUTH_COOKIE_DOMAIN"),
    ENABLE_ADMIN: isE2e ? "true" : optionalString("ENABLE_ADMIN", "false"),
    ENABLE_ADMIN_SEED: isE2e ? "true" : optionalString("ENABLE_ADMIN_SEED", "false"),
    SEED_ADMIN_SECRET: optionalRedacted("SEED_ADMIN_SECRET"),
    ENVIRONMENT: isE2e ? "test" : optionalString("ENVIRONMENT", "development"),
    CF_VERSION_METADATA: Cloudflare.Workers.VersionMetadata(),
    POSTHOG_PROJECT_KEY: optionalString("POSTHOG_PROJECT_KEY"),
    POSTHOG_HOST: optionalString("POSTHOG_HOST", "https://eu.i.posthog.com"),
    RESEND_API_KEY: optionalRedacted("RESEND_API_KEY"),
    RESEND_WEBHOOK_SECRET: optionalRedacted("RESEND_WEBHOOK_SECRET"),
    SENDER_EMAIL: optionalString("SENDER_EMAIL", "Gerald Bahati <contact@geraldbahati.dev>"),
    RECIPIENT_EMAIL: optionalString("RECIPIENT_EMAIL", "contact@geraldbahati.dev"),
    TURNSTILE_SECRET_KEY: optionalRedacted("TURNSTILE_SECRET_KEY"),
    CLOUDFLARE_ACCOUNT_ID: optionalString("CLOUDFLARE_ACCOUNT_ID"),
    CLOUDFLARE_STREAM_API_TOKEN: optionalRedacted("CLOUDFLARE_STREAM_API_TOKEN"),
  },
  dev: {
    host: "localhost",
    port: serverDevPort,
    strictPort: true,
  },
});

export type ServerEnv = Cloudflare.InferEnv<typeof server>;

export default Alchemy.Stack(
  "portfolio-stack",
  {
    providers: Cloudflare.providers(),
    // The e2e stage runs entirely on local emulation, so it must not reach for
    // the Cloudflare-hosted state store: that needs credentials, which CI has
    // no reason to hold, and its absence failed the run before a test opened.
    state: isE2e ? Alchemy.localState() : Cloudflare.state(),
  },
  Effect.gen(function* () {
    const serverWorker = yield* server;
    const webWorker = yield* Cloudflare.Website.Astro("web", {
      rootDir: "../../apps/web",
      compatibility: {
        date: WORKERS_COMPATIBILITY_DATE,
      },
      // Aliases, not Alchemy `redirects`: that writes a zone ruleset rule, which
      // Cloudflare's OAuth scopes cannot grant. The middleware issues the 301.
      domain: webDomain
        ? domainWith(webDomain, process.env.WEB_REDIRECT_DOMAINS, adminDomain)
        : undefined,
      workersDev: !webDomain,
      observability: {
        enabled: true,
        logs: { enabled: true, invocationLogs: true, headSamplingRate: 1, persist: true },
        traces: { enabled: true, headSamplingRate: 0.1, persist: true },
      },
      env: {
        SESSION: Cloudflare.KV.Namespace("session"),
        IMAGES: Cloudflare.Images.Images(),
        PUBLIC_SERVER_URL: serverWorker.url.as<string>(),
        PUBLIC_HOSTNAME: webDomain ?? "",
        PUBLIC_DASHBOARD_HOSTNAME: adminDomain ?? "",
        PUBLIC_POSTHOG_KEY: optionalString("PUBLIC_POSTHOG_KEY"),
        PUBLIC_POSTHOG_HOST: optionalString("PUBLIC_POSTHOG_HOST", "/gbx"),
        PUBLIC_TURNSTILE_SITE_KEY: optionalString("PUBLIC_TURNSTILE_SITE_KEY"),
        PUBLIC_STREAM_CUSTOMER: optionalString(
          "PUBLIC_STREAM_CUSTOMER",
          "customer-pdxnd9di8ybc2kur.cloudflarestream.com",
        ),
        PUBLIC_MEDIA_ORIGIN: optionalString(
          "PUBLIC_MEDIA_ORIGIN",
          "https://media.geraldbahati.dev",
        ),
        PUBLIC_IMAGE_TRANSFORM_ZONE: optionalString(
          "PUBLIC_IMAGE_TRANSFORM_ZONE",
          "media.geraldbahati.dev",
        ),
        PUBLIC_GOOGLE_SITE_VERIFICATION: optionalString("PUBLIC_GOOGLE_SITE_VERIFICATION"),
        CF_VERSION_METADATA: Cloudflare.Workers.VersionMetadata(),
        MONITORING_RATE_LIMIT: Cloudflare.RateLimit("MONITORING_RATE_LIMIT", {
          namespaceId: 1002,
          simple: { limit: 20, period: 60 },
        }),
        ENVIRONMENT: isE2e ? "test" : optionalString("ENVIRONMENT", "development"),
      },
      dev: {
        port: webDevPort,
        strictPort: true,
      },
    });

    // The second portfolio only ships once it has been given a hostname.
    const doorsWorker = doorsDomain
      ? yield* Cloudflare.Website.Astro("doors", {
          rootDir: "../../apps/doors",
          compatibility: {
            date: WORKERS_COMPATIBILITY_DATE,
          },
          domain: domainWith(doorsDomain, process.env.DOORS_REDIRECT_DOMAINS),
          workersDev: false,
          sessionKVBindingName: false,
          observability: {
            enabled: true,
            logs: { enabled: true, invocationLogs: true, headSamplingRate: 1, persist: true },
            traces: { enabled: true, headSamplingRate: 0.1, persist: true },
          },
          env: {
            PUBLIC_SERVER_URL: serverWorker.url.as<string>(),
            // This also makes it wait until the first site has let go of a hostname that moves here.
            PUBLIC_CLASSIC_URL: webWorker.url.as<string>(),
            PUBLIC_HOSTNAME: doorsDomain,
            PUBLIC_POSTHOG_KEY: optionalString("PUBLIC_POSTHOG_KEY"),
            CF_VERSION_METADATA: Cloudflare.Workers.VersionMetadata(),
            MONITORING_RATE_LIMIT: Cloudflare.RateLimit("MONITORING_RATE_LIMIT", {
              namespaceId: 1003,
              simple: { limit: 20, period: 60 },
            }),
            ENVIRONMENT: optionalString("ENVIRONMENT", "development"),
          },
        })
      : undefined;

    // Tests open the finished build, because putting it together can break it as well.
    if (isE2e) {
      yield* Cloudflare.Worker("doors", {
        main: "../../apps/doors/dist/server/entry.mjs",
        bundle: false,
        // Alchemy's local runtime crashes on `_headers` and `_redirects`, so it gets none.
        assets: { directory: "../../apps/doors/dist/client", headers: "", redirects: "" },
        compatibility: {
          date: WORKERS_COMPATIBILITY_DATE,
          flags: ["nodejs_compat"],
        },
        dev: {
          port: 4422,
          strictPort: true,
        },
      });
    }

    return {
      web: webWorker.url,
      server: serverWorker.url,
      ...(doorsWorker ? { doors: doorsWorker.url } : {}),
    };
  }),
);
