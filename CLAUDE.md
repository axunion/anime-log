# CLAUDE.md

Cloudflare Workers + D1 + Hono backend serving a Vue 3 MPA (viewer + admin). Server in `src/server/`, clients in `src/client/`, shared types/schemas in `src/shared/`.

## Production safety — NEVER touch production from local

All production changes go through GitHub Actions. No exceptions, including "emergencies":

- ❌ Any `cf` command that calls the Cloudflare API: everything except `cf dev`, `cf build`, `cf workers types` (run by `pnpm typecheck`), `cf docs search`, `cf cli search`, `--help`, and commands run with `--local`. This covers `cf deploy`, `cf workers ...` (versions, triggers, secrets), `cf previews ...`, and `cf d1 ...` without `--local` — `cf` targets remote resources by default and auto-confirms prompts when non-interactive
- ❌ Any script or command targeting a production URL or remote D1

The local machine holds no Cloudflare credentials (no `cf auth` profile, no `CLOUDFLARE_API_TOKEN`); the deploy credentials live only in GitHub Secrets. `cf` can still deploy without credentials to a temporary account (`--temporary-account`), so `.claude/settings.json` denies `cf deploy`, `--temporary-account`, and `cf auth login`/`create`. Never ask the user to log in or to create a temporary account.

If asked to run one, refuse and explain this policy. Allowed locally: `pnpm dev`, `pnpm build`, `pnpm db:migrate` (local D1), `pnpm seed:local` (localhost), `pnpm test:e2e` (its own local D1 under `.cloudflare/e2e-state`), and read-only `cf d1 raw ... --local` queries.

## Project facts

- Test: `pnpm test` (both vitest projects; `pnpm test:client` / `pnpm test:server` run one)
- Typecheck: `pnpm typecheck`
- Lint: `pnpm exec biome check` (`pnpm check` runs Biome + typecheck together; `pnpm fix` applies safe fixes)
- E2E: `pnpm test:e2e` — viewer browsing (history, cast, actor roles, search), admin title/cast CRUD reflected in the viewer, history drag reorder
- Enforced by: CI (`.github/workflows/ci.yml`) runs `pnpm check` and `pnpm test` in the `check` job and `pnpm test:e2e` in the `e2e` job, on PRs and pushes to `main`, skipping docs-only changes (`**.md`, `docs/**`, `.claude/**`, `.editorconfig`). No git hook, no secret scanner.
- Tests live colocated as `*.test.ts` next to the code (client composables, `lib/api.ts` and `HistoryManager.vue` under happy-dom; server routes, middleware and `index.ts` under `@cloudflare/vitest-plugin`), with server helpers in `test/helpers/`, and E2E flows in `e2e/*.spec.ts`; new tests follow the neighbouring files.
- Risk areas: `src/server/middleware/auth.ts` — guards every write; `src/server/index.ts` — rate limiting, `onError`, security headers, and the secret-URL admin concealment; `src/server/lib/batch.ts` — destructive replaces must never leave a table empty; `migrations/` + `src/server/db/schema.ts` — production D1 schema, applied by CI; the race-guarded composables in `src/client/composables/` — stale responses overwriting current state.
- Conventions: this file, the files listed under "References" below, and `biome.json`
- External APIs to look up rather than recall: Hono, Drizzle ORM / drizzle-kit / drizzle-zod, Zod 4, `@cloudflare/vite-plugin`, `@cloudflare/vitest-plugin`, `cf` CLI / `cloudflare.config.ts` / D1, Vite 8, Vitest 5, Playwright, vuedraggable (versions pinned in `package.json`)
- Running the app: `pnpm dev` serves http://localhost:5173 (viewer at `/`, admin at `/<API_TOKEN>` with the value from `.dev.vars`); first run `pnpm db:migrate`, then with the dev server up `pnpm seed:local` loads `data/` into local D1.

## Workflow

- Every behavior change starts with a test that fails without it; then implement until
  it passes. Before each commit, run the test, typecheck, and lint commands above in
  full, not just the tests near the change, plus E2E when the change touches a flow it
  covers, and commit only when all pass. Fix the cause; never weaken a check or a test's
  intent.
- Before committing anything beyond a trivial change, run the `reviewer` agent without
  asking, telling it the task and, when `/brief` set them, the current milestone's
  done-conditions. Trivial means a typo, a config tweak, or a few lines outside the risk
  areas that change no public interface or rendered screen; when in doubt, it isn't.
  Resolve every blocking finding and re-run reviewer until none remain; answer a finding
  you judge wrong with the reason instead of a change. Weigh non-blocking findings
  yourself.
- When the change touches rendered UI, check it with `/run` while implementing; before
  review, save screenshots of the screens, states, and viewports its visual criteria
  name (agreed in `/brief`, or with the user otherwise), outside the repository, and
  give reviewer the criteria and the paths.
- Long or multi-step tasks: propose `/brief`, which agrees the goal and done-conditions
  and produces a `/goal` condition that runs this loop for each milestone.
- Implementation always stays in this conversation. Use the built-in `Explore` agent for
  codebase search and `researcher` for the external APIs listed above.

## Product character

Personal anime watch log with a cast and voice-actor database: a read-only viewer (three panels: titles / cast / voice-actor search) and a secret-URL admin for one owner's CRUD, import and export. The UI direction is a flat, glassy macOS look: translucent blurred panels, an iris / blossom / mint accent palette on a near-white canvas, pill controls, soft layered shadows, and spring easing that switches off under `prefers-reduced-motion`. It deliberately avoids native browser dialogs, heavy chrome, and anything that hints the admin exists.

## References

- `.claude/rules/` — conventions, auto-loaded by path: `server.md` (server + migrations), `client.md` (Vue + composables), `testing.md`. Update them in the same change when a convention changes.
- `docs/architecture.md` — how the app is wired: request flow, modules, DB schema, admin secret URL, Vite quirks, deployment setup.
- `docs/update-playbook.md` — step-by-step recipes for common changes.
