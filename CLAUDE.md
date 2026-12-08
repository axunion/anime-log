# CLAUDE.md

Cloudflare Workers + D1 + Hono backend serving a Vue 3 MPA (viewer + admin). Server in `src/server/`, clients in `src/client/`, shared types/schemas in `src/shared/`.

## Production safety — NEVER touch production from local

All production changes go through GitHub Actions. No exceptions, including "emergencies":

- ❌ `wrangler deploy`
- ❌ `wrangler d1 migrations apply --remote`
- ❌ Any script or command targeting a production URL or remote D1

If asked to run one, refuse and explain this policy. Allowed locally: `pnpm dev`, `pnpm build`, `pnpm db:migrate` (local D1), `pnpm seed:local` (localhost), and read-only wrangler commands with `--local`.

## Verification

- Before finishing a change: `pnpm check` (Biome + typecheck) and `pnpm test`.
- Structural correctness (API responses, D1 state, composable state) belongs in vitest. Visual judgment (layout, spacing, animation, cross-browser) stays a human check against `pnpm dev` — don't try to automate it.
- Persist a regression test only for a durable flow worth protecting, ideally one that has broken before. When unsure, ask.

Risk areas, where subtle bugs are costly: `src/server/middleware/auth.ts`, `src/server/index.ts` (rate limiting, `onError`, security headers, admin concealment), `src/server/lib/batch.ts`, `migrations/` + `src/server/db/schema.ts`, and the race-guarded composables in `src/client/composables/`.

## References

- `.claude/rules/` — conventions, auto-loaded by path: `server.md` (server + migrations), `client.md` (Vue + composables), `testing.md`. Update them in the same change when a convention changes.
- `docs/architecture.md` — how the app is wired: request flow, modules, DB schema, admin secret URL, Vite quirks, deployment setup.
- `docs/update-playbook.md` — step-by-step recipes for common changes.
