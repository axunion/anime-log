---
paths: ["**/*.test.ts", "test/**"]
---

# Testing Conventions

`pnpm test` runs both vitest projects in one run; `pnpm test:client` / `pnpm test:server` run one.

- **client** (`vitest.client.config.ts`, happy-dom): composables and `lib/api.ts`, colocated as `*.test.ts`.
- **server** (`vitest.workers.config.ts`, `@cloudflare/vitest-pool-workers` with `wrangler.test.toml`): routes, middleware, `index.ts`. `API_TOKEN` is `"test-token"`; `ASSETS` and the rate limiters are unbound.

Vue components and `scripts/` are not tested.

## Server tests

```ts
/// <reference types="@cloudflare/vitest-pool-workers/types" />
import { env } from "cloudflare:test";
const typedEnv = env as unknown as Bindings;

beforeEach(async () => {
  await applySchema(typedEnv.DB); // creates tables if missing, then deletes all rows
});
```

- Helpers in `test/helpers/`: `applySchema`, `seedTitle`, `seedCast`, `seedHistory` (`d1.ts`), and `callApp` (`app.ts`, wraps `app.fetch` with an `auth: true/false` option).
- Unbound bindings are tested by passing stubs in the env argument of `app.fetch()`, e.g. a rate limiter `{ limit: async () => ({ success }) }`.

## Client tests

- Mock `../lib/api.ts` with `vi.mock`; create mock functions referenced in the factory with `vi.hoisted`.
- Reset the module-level singleton refs in `beforeEach`.
- Stub globals (`fetch`, `localStorage`, `FileReader`) with `vi.stubGlobal` and restore with `vi.unstubAllGlobals()`. `FileReader` is constructed with `new`, so stub it with a class, not `vi.fn()`, and fire `onload`/`onerror` asynchronously so handlers are assigned first.
