import { bindings, defineConfig } from "cf/config";

// One function returns the Worker config for every mode:
// - production (`vite build`, `cf deploy`): real D1 ID from CLOUDFLARE_D1_DATABASE_ID
//   (unset or empty falls back to LOCAL_D1_ID, for local and dry-run builds),
//   rate limiters on, API_TOKEN from the deployed secret.
// - development (`vite`): local D1, rate limiters on, API_TOKEN from `.dev.vars`.
// - e2e (`vite --mode e2e`): fixed API_TOKEN and no rate limiters, so Playwright
//   is never throttled; state lives in its own directory (see vite.config.ts).
// - test (Vitest): no ASSETS and no rate limiters; requests pass through unlimited.
//
// Local D1 commands identify the database by ID, so non-production modes share
// LOCAL_D1_ID; `pnpm db:migrate` and `pnpm e2e:server` pass the same value.
const LOCAL_D1_ID = "4a6e1c0d-1f2b-4c3d-8e4f-5a6b7c8d9e0f";

// The Worker tsconfig also type-checks this file through the generated types,
// so declare the one Node global it reads instead of loading Node's types.
declare const process: { env: Record<string, string | undefined> };

export default defineConfig(({ mode }) => {
  const production = mode === "production";
  const e2e = mode === "e2e";
  const test = mode === "test";

  const rateLimiters =
    e2e || test
      ? {}
      : {
          RATE_LIMITER: bindings.rateLimit({
            namespace: "1001",
            simple: { limit: 300, period: 60 },
          }),
          WRITE_RATE_LIMITER: bindings.rateLimit({
            namespace: "1002",
            simple: { limit: 60, period: 60 },
          }),
        };

  return {
    worker: {
      name: e2e ? "anime-log-e2e" : "anime-log",
      compatibilityDate: "2026-12-08",
      entrypoint: "src/server/index.ts",
      assets: { runWorkerFirst: true },
      // Invocation logs record request URLs, and the admin URL contains API_TOKEN.
      observability: { logs: { enabled: true, invocationLogs: false } },
      env: {
        DB: bindings.d1({
          name: "anime-db",
          id: production
            ? process.env.CLOUDFLARE_D1_DATABASE_ID || LOCAL_D1_ID
            : LOCAL_D1_ID,
        }),
        ...rateLimiters,
        ...(test ? {} : { ASSETS: bindings.assets() }),
        API_TOKEN: e2e
          ? bindings.text("e2e-token")
          : test
            ? bindings.text("test-token")
            : bindings.secret(),
      },
    },
  };
});
