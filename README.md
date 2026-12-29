# anime-log

Personal anime watch log with cast and voice actor database.

Built with Cloudflare Workers + D1 (SQLite) + Hono + Vite + Vue 3 + TypeScript.

## Features

- Browse anime titles with full cast lists
- Search by voice actor across all titles
- Watch history tracking with drag-and-drop reordering
- Admin UI for managing titles, cast, and history
- Export/import data as JSON

## Architecture

Two-page Vue 3 MPA (viewer + admin) served by a Cloudflare Worker. The Worker handles both the Hono API (`/api/*`) and static assets in production. In development, `@cloudflare/vite-plugin` unifies Vite HMR and the Worker into a single dev server.

---

## Local Development

### 1. Install dependencies

```bash
pnpm install
```

### 2. Create `.dev.vars`

```
API_TOKEN=any-string-you-choose
```

This file is gitignored. The value becomes the local admin access token.

### 3. Set up the local database

```bash
pnpm db:migrate
```

### 4. Start the dev server

```bash
pnpm dev
```

Opens at **http://localhost:5173**.

| Page | URL |
|------|-----|
| Viewer (read-only) | `http://localhost:5173/` |
| Admin UI | `http://localhost:5173/<API_TOKEN>` |

### 5. Load initial data

**Via Admin UI (recommended):** Import → select `data.json` + `history.json`.

**Via CLI:** place the exported `data.json` and `history.json` in `data/`, then:

```bash
pnpm seed:local   # requires pnpm dev running in another terminal
```

---

## Commands

```bash
pnpm typecheck   # TypeScript type check
pnpm fix         # Biome lint + auto-fix
pnpm test        # Run unit tests (client composables + server routes)
pnpm test:e2e    # Run Playwright E2E flows (first time: pnpm exec playwright install chromium)
pnpm build       # Build locally — deploy goes through GitHub Actions
pnpm db:reset    # Wipe local D1 and re-apply all migrations
```

Run `pnpm check` and `pnpm test` before committing, plus `pnpm test:e2e` when the change touches a flow it covers — CI runs all three, plus a production build, on PRs and pushes to `main`.

---

## Deployment

**All production changes go through GitHub Actions — never deploy or write to production from a local machine.**

Deploy is triggered manually from the GitHub Actions tab (`workflow_dispatch`). CI runs automatically on every push to `main` and on PRs.

First-time setup, the admin URL, and token rotation are described in [docs/architecture.md](docs/architecture.md#deployment).
