# Project facts

- Test: `pnpm test` (both vitest projects; `pnpm test:client` / `pnpm test:server` run one)
- Typecheck: `pnpm typecheck`
- Lint: `pnpm exec biome check` (`pnpm check` runs Biome + typecheck together; `pnpm fix` applies safe fixes)
- E2E: `pnpm test:e2e` — viewer browsing (history, cast, actor roles, search), admin title/cast CRUD reflected in the viewer, history drag reorder
- Enforced by: CI (`.github/workflows/ci.yml`) runs `pnpm check`, `pnpm test`, and a production build validated with `cf deploy --prebuilt --dry-run` in the `check` job and `pnpm test:e2e` in the `e2e` job, on PRs and pushes to `main`, skipping docs-only changes (`**.md`, `docs/**`, `.claude/**`, `.editorconfig`). No git hook, no secret scanner.
- Tests live colocated as `*.test.ts` next to the code (client composables, `lib/` and some admin components under happy-dom; server routes, middleware and `index.ts` under `@cloudflare/vitest-plugin`), with server helpers in `test/helpers/`, and E2E flows in `e2e/*.spec.ts`; new tests follow the neighbouring files.
- Risk areas: `src/server/middleware/auth.ts` — guards every write; `src/server/index.ts` — rate limiting, `onError`, security headers, and the secret-URL admin concealment; `src/server/lib/batch.ts` — destructive replaces must never leave a table empty; `migrations/` + `src/server/db/schema.ts` — production D1 schema, applied by CI; the race-guarded composables in `src/client/composables/` — stale responses overwriting current state.
- Conventions: `.claude/rules/` (path-scoped `server.md`, `client.md`, `testing-setup.md`, plus the always-loaded rules), CLAUDE.md ("Production safety"), `docs/update-playbook.md`, and `biome.json`
- External APIs to look up rather than recall: Hono, Drizzle ORM / drizzle-kit / drizzle-zod, Zod 4, `@cloudflare/vite-plugin`, `@cloudflare/vitest-plugin`, `cf` CLI / `cloudflare.config.ts` / D1, Vite 8, Vitest 5, Playwright, vuedraggable (versions pinned in `package.json`)
- Running the app: `pnpm dev` serves http://localhost:5173 (viewer at `/`, admin at `/<API_TOKEN>` with the value from `.dev.vars`); first run `pnpm db:migrate`, then with the dev server up `pnpm seed:local` loads `data/` into local D1.
