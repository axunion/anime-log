---
paths: ["src/client/**"]
---

# Client Conventions (Vue 3)

## Shared rules

- HTTP only through `lib/api.ts` (`get`, `post`, `patch`, `put`, `del`) — never raw `fetch`. Writes attach the token automatically.
- Types from `@shared/types`. Year fields go through `parseYear()` from `lib/year.ts`, which accepts only `MIN_YEAR`–`MAX_YEAR` from `@shared/constants` (the server's range).
- Token only via `useAuth()`, never `localStorage` directly. `useAuth`'s token is a plain `let`, not a `ref`: `admin/main.ts` sets it before mount and nothing reads it reactively.
- `patch()` for partial updates; `put()` only for full-replacement endpoints.

## Components

- `<script setup lang="ts">` only, never the Options API (`defineComponent`, `data()`, `methods`); block order `<script>` → `<template>` → `<style scoped>`.
- Type-only `defineProps<{...}>()` / `defineEmits<{...}>()` (with `withDefaults` when needed).
- `v-for` always has `:key`. No direct DOM manipulation; use template refs.
- Logic belongs in composables or `lib/` (they are unit-tested; components are covered by the E2E flows, plus component tests for some admin components).
- Never `window.confirm()`/`alert()`/`prompt()`. Destructive actions use `await useConfirm().confirm({ message })`; `<ConfirmDialog />` is mounted once in each app's root `App.vue`.
- Overlay UI uses `<Modal>` from `components/AppModal.vue` (`v-model:open`, `title`, `size`, `closeOnOverlay`, `closeOnEsc`, slots `header`/default/`footer`).
- Admin add forms sit at the top of their section, right after `<h2 class="admin-section-title">`, as `<form class="admin-form" @submit.prevent="onAdd">`. Exception: titles — `TitleManager.vue` has only an add button that opens `TitleAddModal.vue`, because a title is always created together with its cast, and the new row is auto-selected and scrolled into view.
- Buttons use the global `.btn` + `.btn--primary` / `--danger` / `--ghost` from `styles/base.css`; restyle via `--btn-*` custom properties. Radii, shadows, easing, durations and colors come from the `--radius-*`, `--shadow-*`, `--ease-*`, `--dur-*`, `--danger-color`, `--on-accent` tokens. `--dur-*` drop to `0s` under `prefers-reduced-motion`, so transitions using them need no media query.

## Composables

- App-wide composables keep their state `ref`s at **module scope** so every caller shares one instance. Instance-scoped composables that take arguments (`useFilter`) declare refs inside the function and accept `Ref<T>` inputs.
- Named export `useXxx` from `useXxx.ts`, returning all refs and functions.
- Data-fetching composables expose `error` and `loading` (`useCastView`: `castError` and `castLoading` for `loadCast`; `loadVoice` failures just leave the panel blank); `fetchXxx` normalizes errors into `error` and does not re-throw.
- Writes go through a local `mutate()` helper that runs the write plus a re-fetch, sets `error`, and **re-throws** (see `useTitles.ts`). Never patch the array in place.
- Callers of re-throwing writes: wrap in try/catch and return early when there is success-only cleanup (e.g. clearing a form); template-bound handlers must also catch to avoid unhandled rejections. The error itself is shown by the App.vue banner.
- Superseded async loads use `createRaceToken()` from `lib/raceToken.ts`: take `race.next()` before the request, drop the result if it no longer equals `race.current()`, and call `race.invalidate()` when clearing.
- When viewer and admin needs diverge, split into `useFooView.ts` (read state, race guard, module-level state) and `useFooEdit.ts` (writes only, no state).
- Deviation: `useCastEdit` writes don't re-fetch. `CastEditor.vue` rebuilds `rows` and `savedRows` from the payload it saved, unless another title was selected meanwhile; a title left and reselected mid-save is reloaded instead, even when the save fails. Any other caller must re-fetch via `useCastView().loadCast`.
