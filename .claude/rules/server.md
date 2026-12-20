---
paths: ["src/server/**", "migrations/**"]
---

# Server Conventions (Hono + D1 + Drizzle)

## Route handlers

- `authMiddleware` on every `POST`/`PUT`/`PATCH`/`DELETE`; never on `GET`.
- Path params: `idParam.parse(c.req.param("id"))` from `@shared/schemas/common` — never bare `Number()`. Invalid input throws `ZodError` → 400.
- Bodies of `POST`/`PATCH`/`PUT` are parsed with zod schemas derived from `createInsertSchema` (drizzle-zod), never `c.req.json<T>()` alone. Client-shared schemas live in `src/shared/schemas/`; server-only ones stay in the route file.
- Every string gets `.max()` and every array a count cap, even behind auth (defense in depth against a leaked token). Use `MAX_NAME_LENGTH`, `MAX_CAST_PER_TITLE`, `MAX_IMPORT_ROWS` from `@shared/schemas/common`; years go through `yearInput` (`MIN_YEAR`–`MAX_YEAR`).
- Let errors bubble to `app.onError`: `ZodError` → 400, UNIQUE violation → 409, anything else → generic 500. No per-route try/catch.
- Before `PATCH`/`DELETE`, or inserting a child row, select the target/parent and return `404 { error: "Not found" }` if absent.
- `PATCH` = partial update; `PUT` = full replacement of a set (reorder, `PUT /api/titles/:id/cast`). Never `PUT` for partial updates.
- Response types shared with the client go in `src/shared/types.ts`; server-internal types (join rows) in `src/server/types.ts`. Hono apps use the generated `Env` (from `cloudflare.config.ts`) as `Bindings`; never hand-write binding types. Never import Workers types into `src/shared/`.
- A new route module is mounted in `src/server/index.ts` under `/api/<name>`.

## Queries

Get a Drizzle instance per request with `getDb(c.env.DB)`.

**Partial updates** use raw SQL with `COALESCE` so omitted NOT NULL fields keep their value, and set `updated_at = datetime('now')`. For a nullable field, "key absent" (keep) and "key: null" (clear) differ, so check key presence on the raw body before zod parsing (see `PATCH /api/history/:id`):

```ts
const rawBody = await c.req.json<Record<string, unknown>>();
const body = updateHistory.parse(rawBody);
if ("display_name" in rawBody) { /* SET display_name = ?, year = COALESCE(?, year) */ }
else { /* SET year = COALESCE(?, year) */ }
```

**sort_order** is assigned in SQL to avoid a MAX+1 race:
`sort_order: sql\`COALESCE((SELECT MAX(sort_order)+1 FROM foos), 0)\``

**Batches** (`src/server/lib/batch.ts`): `batchAll(db, stmts)` runs every statement in one `db.batch()` call, which D1 executes as one transaction (D1 documents no per-batch statement limit; a batch counts as one query toward the per-invocation limit, 50 on Free). Never split a batch: each call is its own transaction. Wrap delete statements with `asDeleteBatch()` (Drizzle's delete type doesn't satisfy `BatchItem`). For destructive replace, put the delete and every insert in the same `batchAll` so a failure never leaves a table empty; a child row whose parent is inserted in the same batch finds it with a subquery on a unique column (see `routes/import.ts`, `POST /api/titles`).

**D1 parameter limit**: each statement allows at most 100 bound parameters, so a multi-row `INSERT ... VALUES` holds at most `floor(100 / boundColumns)` rows (titles: 2 columns → 50; cast: 4 including the title subquery's name → 25, `lib/cast.ts`; history: 4 → 25). Split rows with `chunk()` from `lib/batch.ts` into one statement per chunk and run them all in one `batchAll`; never one statement per row. Bulk updates use one `UPDATE ... SET col = CASE id WHEN ? THEN ? ... END WHERE id IN (...)` per chunk (3 parameters per id → 33, see `PUT /api/history/reorder`).

## `src/server/index.ts` pitfalls

- Every response gets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Strict-Transport-Security`, `Referrer-Policy: no-referrer` (keeps the token-bearing admin URL out of Referer headers) and `X-Robots-Tag: noindex` (personal site, never indexed).
- Security-header middleware must clone `c.res` before setting headers — ASSETS responses have immutable headers. CSP is not set here; it comes from `src/client/public/_headers` (production only; the Vite dev server ignores `_headers`).
- `/:secret` admin route: compare with `timingSafeEqual`; fail closed (proxy to ASSETS without comparing) when `API_TOKEN` is unset; inject the token as `<meta>` (not `<script>`, to satisfy CSP), HTML-escaped; respond with `Cache-Control: no-store`. On mismatch, proxy to ASSETS so single-segment static files still work.
- `@cloudflare/vite-plugin` dev mode doesn't support inline-segment params (`/prefix-:secret`); use full-segment params only.
- `app.notFound` proxies non-`/api` paths to ASSETS; `/api/*` always gets a JSON 404.
- Over a rate limit → `429 { error: "Too Many Requests" }` with `Retry-After: 60`.
- `authMiddleware` fails closed: 500 `"Server misconfigured"` when `API_TOKEN` is unset.
- `ASSETS`, `RATE_LIMITER`, `WRITE_RATE_LIMITER` are unbound in tests; middleware must skip when a binding is absent. Rate-limit counters are per Cloudflare location and eventually consistent — abuse dampening, not exact accounting. Rate-limit `period` in `cloudflare.config.ts` must be 10 or 60.

## Schema and migrations

- `src/server/db/schema.ts` is the source of truth. Edit it → `pnpm db:generate` → `pnpm db:migrate` (local). Never hand-write migration SQL. `pnpm db:check` verifies journal/snapshot integrity.
- `migrations/meta/` is Drizzle Kit's journal and snapshots: committed, never deleted.
- SQLite only: `integer(...).primaryKey({ autoIncrement: true })`, timestamps as `text(...).default(sql\`(datetime('now'))\`)`, `text` instead of `VARCHAR`/`ENUM`.
- SQLite rejects a function default (`datetime('now')`) in `ALTER TABLE ADD COLUMN`. Adding such a column to an existing table means a nullable column set explicitly in UPDATEs, or a table rebuild.
