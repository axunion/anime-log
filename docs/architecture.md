# Architecture Reference

Detailed reference for this repo's structure. `CLAUDE.md` and `.claude/rules/` have the operational rules; this file has the "how it's wired" facts.

This is a **Cloudflare Workers + D1 + Hono** backend serving a **Vue 3** MPA (two pages: viewer and admin).

## Request flow

```
Browser → Vite dev server (port 5173)
            ├── /api/*       → @cloudflare/vite-plugin → Worker (src/server/index.ts via Hono)
            └── /*           → Static files (index.html, admin.html, src/client/)
```

In production, the Worker serves everything: API routes via Hono, static assets (the client build in `.cloudflare/output`) via the `assets` binding.

## Shared (`src/shared/`)

Types, schemas, and constants shared between server and client, imported via the `@shared` alias.

- `types.ts` — Canonical API response types (`Title`, `CastMember`, `TitleDetail`, `HistoryEntry`, `VoiceResult`, `CastInput`). Import these on both sides instead of duplicating type definitions.
- `constants.ts` — `Tab`, `AdminTab` union types derived from `as const` arrays, and `MIN_YEAR`/`MAX_YEAR` (kept out of `schemas/` so the client can import them without zod). No Cloudflare-specific types here.
- `schemas/common.ts` — `idParam = z.coerce.number().int().positive()` for path parameter validation, plus input size caps (`MAX_NAME_LENGTH = 200`, `MAX_CAST_PER_TITLE = 500`, `MAX_IMPORT_ROWS = 10000`) applied to all string/array inputs in server schemas.

Never import Cloudflare Workers types (`D1Database`, etc.) into `src/shared/` — they are not available in the client build.

## Server (`src/server/`)

- `index.ts` — Hono app entry. Mounts five route modules. Global `onError` handles ZodError → 400 and UNIQUE constraint → 409. Admin page routing, ASSETS proxy, and per-IP rate limiting middleware are handled here (not in route modules). Rate limit bindings come from `cloudflare.config.ts` (global: 300 req/min, writes: 60 req/min per IP per Cloudflare location); they are absent in the `test` and `e2e` modes and requests pass through unlimited.
- `middleware/auth.ts` — Bearer token middleware for write endpoints. Token comes from the `API_TOKEN` GitHub Secret in production (uploaded with each deploy), `.dev.vars` in local development.
- `routes/titles.ts` — CRUD for titles + per-title cast routes (`GET/POST/PUT /:id/cast`).
- `routes/cast.ts` — Cross-title voice actor search (`GET /api/cast?actor=...`) and individual cast PATCH/DELETE.
- `routes/history.ts` — Watch history CRUD with `PUT /api/history/reorder` (accepts `{ ids: number[] }` for bulk sort_order update via D1 batch).
- `routes/export.ts` — `GET /api/export/data` and `/api/export/history` — download all titles/cast/history as JSON.
- `routes/import.ts` — `POST /api/import/data` and `/api/import/history` — full destructive replace (requires `?confirm=replace-all` and Bearer token).
- `types.ts` — server-internal row types. Binding types come from the generated `Env` (see Worker config below); `Env` merges every mode, so `ASSETS` and the rate limiters are optional because some modes leave them unbound.
- `lib/batch.ts` — `asBatch`, `asDeleteBatch`, and `batchAll`, which runs statements in one D1 batch (one transaction).
- `lib/cast.ts` — cast input schema and the multi-row insert builder (25 rows per statement) shared by the cast-writing routes.

The `/:secret` admin route compares the path segment against `API_TOKEN` with `timingSafeEqual`. On match it serves `admin.html` with the token injected via `<meta name="x-api-token">`. Requests to `/admin.html`, `/admin`, and `/admin/` return 404 directly. Unmatched non-API paths proxy to `ASSETS`.

## Client (`src/client/`)

Two independent Vue 3 apps (MPA). Each mounts via `createApp(App).mount("#app")`.

- `index.html` + `viewer/` — Read-only anime viewer. 3-panel layout (titles / cast / voice actor search).
- `admin.html` + `admin/` — CRUD admin UI. Token stored in `localStorage` as `api_token` via `useAuth`.

- `composables/` — shared Vue composables (module-level singleton pattern):
  - `useAuth.ts` — token state, `setToken`, `getToken`. Token is injected via `<meta name="x-api-token">` on secret URL access and persisted to `localStorage`.
  - `useFilter.ts` — reactive text filter with multi-word regex.
  - `useTitles.ts` — title list state with `error`/`loading`.
  - `useCastView.ts` — selected title detail (with `castError`/`castLoading`) + voice actor search, race guard; shared by the viewer and the admin cast editor.
  - `useCastEdit.ts` — admin: cast write operations (add, update, delete, replace).
  - `useHistory.ts` — history list CRUD + reorder with `error`/`loading`.
  - `useConfirm.ts` — confirmation dialog state; pair with `<ConfirmDialog />` in each app's root `App.vue`.
  - `useDataPortability.ts` — import/export logic for admin toolbar.

- `lib/api.ts` — Fetch wrapper. `get()` is unauthenticated; `post()`, `patch()`, `put()`, `del()` attach Bearer token.
- `lib/raceToken.ts` — `createRaceToken()` for cancellable async loads.
- `lib/year.ts` — `parseYear`: a typed year within `MIN_YEAR`–`MAX_YEAR`, or null.
- `lib/castInput.ts` — `validateCast` / `parseCastTsv`: trims cast rows or tab-separated lines and reports the ones missing a name, shared by the title-add modal and the cast editor.
- `styles/base.css` — Global CSS custom properties and resets.

## Database schema

Schema source of truth: `src/server/db/schema.ts` (Drizzle ORM `sqliteTable` definitions).

Three tables in D1 (SQLite):
- `titles` (id, title UNIQUE, year, timestamps)
- `cast_members` (title_id FK→titles CASCADE, actor_name, character_name, sort_order, updated_at NOT NULL with default)
- `history` (title_id FK→titles CASCADE, display_name nullable, year, sort_order, updated_at NOT NULL with default)

Indexes: `idx_cast_title_sort` on cast_members(title_id, sort_order); `idx_history_sort_order` on history(sort_order).

To add columns or tables: edit `schema.ts` → `pnpm db:generate` → `pnpm db:migrate`.

To query the local D1 database directly:
```bash
pnpm exec cf d1 raw 4a6e1c0d-1f2b-4c3d-8e4f-5a6b7c8d9e0f --local --sql "SELECT COUNT(*) FROM titles"
```

## Vite config notes

- Vue plugin (`@vitejs/plugin-vue`) listed before `cloudflare()` in plugins array.
- Vite's root is the project root because `@cloudflare/vite-plugin` 2 reads `cloudflare.config.ts` only from there; the HTML entries (`index.html`, `admin.html`) sit at the root for clean URLs, and `publicDir` points at `src/client/public`.
- `environments.client.build` holds `rolldownOptions.input` (not top-level `build`) — at the top level the Worker build also takes the HTML files as entries and fails.
- `persistState` — `.cloudflare/state` normally, `.cloudflare/e2e-state` under `--mode e2e`. `cf d1 ... --local` reads `.cloudflare/state` by default, so `pnpm db:migrate` and the dev server share one database.
- `--mode e2e` (used by `pnpm e2e:server`) selects the `e2e` mode of `cloudflare.config.ts` and `.cloudflare/e2e-state`, so E2E runs get a fixed `API_TOKEN`, no rate limiters, and a database separate from local dev data.
- `vite build` writes Build Output to `.cloudflare/output` (Worker bundle and client assets), which `cf deploy` uploads. Worker types (runtime APIs and the bindings in `cloudflare.config.ts`) are generated into `.cloudflare/types` by the plugin and by `cf workers types`, which `pnpm typecheck` runs first.

## Worker config (`cloudflare.config.ts`)

One function returns the Worker config for each mode: `production` (`vite build`, `cf deploy`), `development` (`vite`), `test` (vitest), and `e2e`. Local D1 commands take a database ID, so the non-production modes share a fixed placeholder ID that `pnpm db:migrate` and `pnpm e2e:server` pass to `cf d1 migrations apply --local`. Production reads the real ID from `CLOUDFLARE_D1_DATABASE_ID`. `API_TOKEN` is a declared secret: `.dev.vars` in development, the deployed secret in production, a fixed value in `test` and `e2e`. Workers Logs keeps errors and `console` output but not invocation logs, which record request URLs and so would store the secret admin URL.

## Data management

Two workflows for moving data in and out:

**Local DB initialization** — seed from `data/data.{json,js}` + `data/history.{json,js}` (gitignored):
```bash
pnpm db:reset         # apply schema only
pnpm dev              # start dev server (separate terminal)
pnpm seed:local       # auto-detects .json (preferred) or legacy .js (PAGE.data / PAGE.history), POSTs to localhost
```

**Backup and restore via Admin UI** — the recommended round-trip for everyday use:
- Export: Admin UI → Export button → saves `data.json` + `history.json` locally
- Import: Admin UI → Import button → select both files → confirm

Both import endpoints require `?confirm=replace-all` and a Bearer token, and perform a full destructive replace.

## Deployment

CI (`.github/workflows/ci.yml`) runs the checks on PRs and pushes to `main`, skipping docs-only changes. Deploy (`.github/workflows/deploy.yml`) is triggered manually via `workflow_dispatch`. The `dry_run` input (default: `true`) runs check + test + E2E + `cf build` + `cf deploy --prebuilt --dry-run` (build and validate, no upload) without touching production. Set `dry_run=false` for a real deploy.

### First-time setup

1. `pnpm exec cf d1 create --name anime-db` → note the database ID
2. Generate `API_TOKEN` with `openssl rand -hex 16`. This value is also the admin URL path segment; Cloudflare's log redaction recognizes hex IDs only from 32 digits up.
3. Register four GitHub Secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_D1_DATABASE_ID`, `API_TOKEN`
4. Make sure the account has a `workers.dev` subdomain (Cloudflare Dashboard → Workers & Pages); `cf` cannot register one non-interactively.
5. Trigger Deploy with `dry_run=true` to verify the build (it does not check the secrets or the account), then `dry_run=false` for the first real deploy.

The real deploy builds once and validates that build, applies remote D1 migrations with `cf d1 migrations apply "$CLOUDFLARE_D1_DATABASE_ID"`, then uploads the same build with `cf deploy --prebuilt`. It passes `API_TOKEN` through `--secrets-file` because `cf` refuses to create a Worker whose declared secrets are missing. `cloudflare.config.ts` reads the database ID from `CLOUDFLARE_D1_DATABASE_ID`, so it never lives in the repository.

### Admin page access

Access the admin page via the secret URL — it is not served at `/admin.html`:

```
https://<your-worker>.workers.dev/<API_TOKEN>
```

Subsequent visits auto-authenticate (token stored in `localStorage`). For local development:
```
http://localhost:5173/<API_TOKEN from .dev.vars>
```

To rotate the token: update the `API_TOKEN` GitHub Secret → run Deploy with `dry_run=false` → re-bookmark the new URL. A value changed in the Cloudflare Dashboard is overwritten by the next deploy.
