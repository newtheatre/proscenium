---
name: nuxt-app
description: Nuxt 4.7 app-side conventions for this project: app/ directory layout, data fetching (useFetch, useAsyncData, $fetch), SSR-safe state (useState, callOnce), hydration safety, routing, layouts, middleware, plugins, SEO/head, error handling and accessibility. Use when writing or changing anything under app/, nuxt.config.ts, app.config.ts or layers/, or when debugging hydration mismatches, double fetching or stale data.
paths: "layers/*/app/**, site/app/**, nuxt.config.ts, layers/*/nuxt.config.ts"
metadata:
  nuxt: "4.7.x (docs pinned at tag v4.7.1)"
---

# Nuxt 4.7: app conventions

Authoritative source: https://nuxt.com/llms-full.txt (docs at tag v4.7.1). For API details beyond this skill, use the Nuxt MCP server if configured (`claude mcp add --transport http nuxt https://nuxt.com/mcp`).

UI work also loads the `nuxt-ui` skill; layout and product decisions load `scannable-ui` and `design-judgment`. Server code under `server/` follows `nuxt-server`.

## Project layout (Nuxt 4 `app/` structure)

```
app/
  app.vue  error.vue  app.config.ts
  assets/css/main.css      # @import "tailwindcss"; @import "@nuxt/ui";
  components/  composables/  layouts/  middleware/  pages/  plugins/  utils/
  types/                   # auto-imported in the Vue app only
server/                    # Nitro: see nuxt-server skill
shared/utils/ shared/types/  # auto-imported in BOTH app and server
public/  layers/  modules/  test/
nuxt.config.ts
```

- `~` / `@` → `app/`; `~~` / `@@` → project root; `#shared` → `shared/`; `#server` → `server/` (server only).
- Only top-level files in `composables/`, `utils/`, `shared/utils/`, `shared/types/` are auto-imported. Nested folders need `imports.dirs` or an explicit import.
- **Never import server code into the app, or app code (components, composables) into `server/` or `shared/`.** Code in `shared/` may not import Vue or Nitro. Types used on both sides go in `shared/types/`.
- Components are named from their path (`components/base/Button.vue` → `<BaseButton>`). Prefix `Lazy` to code-split. `.client.vue` / `.server.vue` suffixes for client-only / server-only components.

## Rules that always apply

1. **`<script setup lang="ts">` everywhere.** Use auto-imports; don't import `ref`, `computed`, `useFetch`, etc. by hand.
2. **Initial data → `useFetch` / `useAsyncData`. Event-driven calls (submit, click) → `$fetch`.** A bare `$fetch` in setup fetches twice (server + client).
3. **Give `useAsyncData` an explicit, unique key** (`` `user:${id}` ``): always in custom composables. Calls sharing a key share `data/error/status` and must use the same `handler`, `deep`, `transform`, `pick`, `getCachedData`, `default`.
4. **`data` is a shallow ref by default (`deep: false`).** Replace objects (`data.value = { ...data.value, name }`) or opt in with `deep: true`.
5. **Handle every state.** Use `status` (`idle | pending | success | error`) and `error`; a non-awaited or `lazy` fetch must render a loading state (`USkeleton`) and an error state (`UAlert` / `UEmpty`).
6. **Reactive URLs:** pass a getter `useFetch(() => \`/api/users/${id.value}\`)` or reactive `query: { id }`. `watch: [id]` does NOT rebuild a string URL built once.
7. **`useAsyncData` is for fetching, not side effects.** Run Pinia actions / one-time init with `await callOnce(...)`.
8. **Global state:** `useState('key', () => init)` wrapped in a composable (`export const useCart = () => useState<Cart>('cart', ...)`). Never `export const state = ref()` at module scope: it leaks between requests on the server. State must be JSON-serializable.
9. **No browser APIs during setup** (`window`, `localStorage`, `document`, `Math.random()`, `Date.now()` rendered into HTML). Use `useCookie`, `useState`, `onMounted`, `<ClientOnly>`, or CSS breakpoints (`hidden md:block`) instead of `window.innerWidth` checks. Treat hydration warnings as bugs.
10. **Errors:** `throw createError({ status: 404, statusText: 'Not Found' })` (use `status`/`statusText`; long or non-ASCII text goes in `message`). Client-side errors are non-fatal unless `fatal: true`. Custom page is `app/error.vue` with `clearError({ redirect: '/' })`.
11. **Every route gets a distinct `<title>`** (`useHead({ title })` + a `titleTemplate` in `app.vue`). Use `useSeoMeta` for meta tags and `useHeadSafe` for anything containing user input.
12. **Navigation uses `<NuxtLink>` / `to` props**, never `<a href>` or `router.push` for plain links. `navigateTo()` in middleware and handlers.
13. **Prefer composables over plugins.** If a plugin is async, set `parallel: true`. Keep plugin setup cheap: it blocks hydration.
14. **Runtime config:** secrets in `runtimeConfig` (server only), browser-safe values in `runtimeConfig.public`, overridden by `NUXT_*` / `NUXT_PUBLIC_*` env vars. `app.config.ts` is for public, build-time UI config (theme colors, icons): never secrets.
15. **Lint with `@nuxt/eslint`** (`npx nuxt add eslint`), flat config in `eslint.config.mjs`.

## Data-fetching quick patterns

```vue
<script setup lang="ts">
const route = useRoute()

// Blocking (default): SSR waits, client navigation waits
const { data: project, error, refresh } = await useFetch(() => `/api/projects/${route.params.id}`, {
  pick: ['id', 'name', 'status', 'owner'] // smaller payload
})
if (error.value?.status === 404 || !project.value) {
  throw createError({ status: 404, statusText: 'Not Found' })
}

// Non-blocking secondary data: render a skeleton while pending
const { data: activity, status } = useLazyFetch(() => `/api/projects/${route.params.id}/activity`, {
  server: false // not SEO-relevant
})

// Event-driven mutation
const toast = useToast()
async function rename(name: string) {
  await $fetch(`/api/projects/${route.params.id}`, { method: 'PATCH', body: { name } })
  await refresh() // or refreshNuxtData(key) when the data was fetched with an explicit key elsewhere
  toast.add({ title: 'Project renamed', color: 'success' })
}
</script>
```

Details, options added in 4.2–4.6 (`timeout`, `enabled`, `serialize`, `middleware`, `createUseFetch` addons) and recipes: [references/data-fetching.md](references/data-fetching.md).

## When to read the references

| Task | Read |
|---|---|
| Fetching, caching, refreshing, custom fetch composables | [data-fetching.md](references/data-fetching.md) |
| Shared state, Pinia, hydration bugs, rendering modes, route rules, lazy hydration, performance | [state-rendering-performance.md](references/state-rendering-performance.md) |
| Pages, layouts, middleware, SEO/head, error pages, accessibility (announcers, focus, skip links) | [routing-seo-errors-a11y.md](references/routing-seo-errors-a11y.md) |

## Before you finish a change

- No hydration warnings in the browser console; no `$fetch` in setup for initial data.
- Every async view has loading, empty and error states.
- New routes have a unique title; links are `NuxtLink`/`to`.
- No cross-imports between `app/` and `server/`; shared types live in `shared/types/`.
- `npx nuxt typecheck` and `npx eslint .` pass.
