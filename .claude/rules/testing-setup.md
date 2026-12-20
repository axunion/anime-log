---
paths: ["**/*.test.ts", "test/**", "e2e/**"]
---

# Testing Conventions

- **client** (`vitest.client.config.ts`, happy-dom): composables, `lib/`, and some admin components (`admin/components/*.test.ts`), colocated as `*.test.ts`.
- **server** (`vitest.workers.config.ts`, `@cloudflare/vitest-plugin` loading the `test` mode of `cloudflare.config.ts`): routes, middleware, `index.ts`. `API_TOKEN` is `"test-token"`; `ASSETS` and the rate limiters are unbound.

`pnpm test:e2e` runs the separate **e2e** suite (`playwright.config.ts`, `@playwright/test`, Chromium): user flows in `e2e/*.spec.ts`. `scripts/` is not tested. Playwright starts `pnpm e2e:server` on port 5174: `vite --mode e2e`, the `e2e` mode of `cloudflare.config.ts` (`API_TOKEN` is `"e2e-token"`, rate limiters unbound), and a fresh D1 under `.cloudflare/e2e-state`, so local dev data is never touched. First run locally: `pnpm exec playwright install chromium`.

## Server tests

```ts
import { env } from "cloudflare:workers"; // typed as the generated `Env` (all modes merged; bindings some modes leave unbound are optional)

beforeEach(async () => {
  await applySchema(env.DB); // creates tables if missing, then deletes all rows
});
```

- Helpers in `test/helpers/`: `applySchema`, `seedTitle`, `seedCast`, `seedHistory`, `seedManyHistory` (one-statement bulk seed), `recordBatches` (wraps a D1 binding to record each `batch()` call's statement count) (`d1.ts`), and `callApp` (`app.ts`, wraps `app.fetch` with an `auth: true/false` option).
- Unbound bindings are tested by passing stubs in the env argument of `app.fetch()`, e.g. a rate limiter `{ limit: async () => ({ success }) }`.

## Client tests

- Mock `../lib/api.ts` with `vi.mock`; create mock functions referenced in the factory with `vi.hoisted`.
- Reset the module-level singleton refs in `beforeEach`; that reset is what keeps tests self-contained.
- Stub globals (`fetch`, `localStorage`, `FileReader`) with `vi.stubGlobal` and restore with `vi.unstubAllGlobals()`. `FileReader` is constructed with `new`, so stub it with a class, not `vi.fn()`, and fire `onload`/`onerror` asynchronously so handlers are assigned first.

## E2E tests

- Each test seeds its own data with `seed(request, { titles, history })` from `e2e/helpers.ts`, which replaces everything through the import API; tests run one at a time (`workers: 1`) because they share one database; the reseed is what keeps them self-contained.
- Open the admin at `/${API_TOKEN}` (from `e2e/helpers.ts`), and assert the result where a user would see it, typically the viewer at `/`.
- Prefer role and placeholder locators; fall back to the component class names when the markup has no accessible name.
