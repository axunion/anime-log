# CLAUDE.md

Cloudflare Workers + D1 + Hono backend serving a Vue 3 MPA (viewer + admin). Server in `src/server/`, clients in `src/client/`, shared types/schemas in `src/shared/`.

## Production safety — NEVER touch production from local

All production changes go through GitHub Actions. No exceptions, including "emergencies":

- ❌ Any `cf` command that calls the Cloudflare API: everything except `cf dev`, `cf build`, `cf workers types` (run by `pnpm typecheck`), `cf docs search`, `cf cli search`, `--help`, and commands run with `--local`. This covers `cf deploy`, `cf workers ...` (versions, triggers, secrets), `cf previews ...`, and `cf d1 ...` without `--local` — `cf` targets remote resources by default and auto-confirms prompts when non-interactive
- ❌ Any script or command targeting a production URL or remote D1

The local machine holds no Cloudflare credentials (no `cf auth` profile, no `CLOUDFLARE_API_TOKEN`); the deploy credentials live only in GitHub Secrets. `cf` can still deploy without credentials to a temporary account (`--temporary-account`), so `.claude/settings.json` denies `cf deploy`, `--temporary-account`, and `cf auth login`/`create`. Never ask the user to log in or to create a temporary account.

If asked to run one, refuse and explain this policy. Allowed locally: `pnpm dev`, `pnpm build`, `pnpm db:migrate` (local D1), `pnpm seed:local` (localhost), `pnpm test:e2e` (its own local D1 under `.cloudflare/e2e-state`), and read-only `cf d1 raw ... --local` queries.

## References

- `.claude/rules/` — project facts, workflow, and conventions: always-loaded rules, plus `server.md` (server + migrations), `client.md` (Vue + composables), and `testing-setup.md` (vitest + E2E) loaded by path. Update them in the same change when a convention changes.
- `docs/architecture.md` — how the app is wired: request flow, modules, DB schema, admin secret URL, Vite quirks, deployment setup.
- `docs/update-playbook.md` — step-by-step recipes for common changes.
