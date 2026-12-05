# State, rendering, hydration and performance: Nuxt 4.7 reference

Condensed from nuxt.com docs (tag v4.7.1): State Management, Rendering Modes, Best Practices › Hydration / Performance / Plugins, Directory Structure › components.

## Shared state

```ts
// app/composables/useCurrentTeam.ts
export const useCurrentTeam = () => useState<Team | null>('current-team', () => null)
```

- `useState(key, init)` is an SSR-safe `ref`: serialized into the payload and shared by key across components.
- Values must be JSON-serializable (no classes, functions, symbols).
- **Never** `export const x = ref()` at module scope: on the server it is shared between requests (data leaks, memory leaks).
- Seed async state once: `await callOnce(async () => { config.value = await $fetch('/api/config') })` (typically in `app.vue` or a layout).
- Pinia (`npx nuxt add pinia`) for larger stores; stores live in `app/stores/`; call actions via `callOnce`, not inside `useAsyncData`.
- `clearNuxtState(key)` invalidates; `{ reset: true }` (4.4+) restores the `init` value.
- Cookie-backed state that must survive reloads: `useCookie('theme', { default: () => 'light' })` (`refresh: true` 4.4+ renews expiry on write).

## Hydration mismatches: causes and fixes

| Cause | Fix |
|---|---|
| `localStorage`, `window`, `document` in setup | `useCookie`, or read in `onMounted`, or `<ClientOnly>` with a `#fallback` of the same size |
| `Math.random()`, `Date.now()`, `new Date()` rendered | Compute once with `useState('k', () => ...)`; format dates with a fixed locale/time zone or use `<NuxtTime>` |
| `v-if="window.innerWidth > 768"` | Tailwind breakpoints: `hidden md:block` / `md:hidden` |
| Browser-only libraries (tag managers, charts) | Init in `onMounted`, a `.client.ts` plugin, or a `.client.vue` component |
| Color mode–dependent markup | `UColorMode*` components, or `<ClientOnly>` around custom toggles |

Hydration warnings are bugs: they re-render the tree, can break event listeners and cause layout shifts.

## Rendering modes and route rules

Universal rendering (SSR + hydration) is the default. Mix strategies per route in `nuxt.config.ts`:

```ts
export default defineNuxtConfig({
  routeRules: {
    '/': { prerender: true },
    '/blog/**': { isr: 3600 },
    '/pricing': { swr: 600 },
    '/app/**': { ssr: false },          // SPA section; page components dropped from the server bundle
    '/api/public/**': { cors: true },
    '/old': { redirect: '/new' },
    '/legal/**': { prerender: true, noScripts: true }
  }
})
```

Available keys: `redirect`, `proxy`, `ssr`, `cors`, `headers`, `swr`, `isr`, `prerender`, `noScripts`, `appMiddleware`, `appLayout` (4.3+). Route rules are not a security boundary: authorize in server code.

Page-level alternative (experimental, needs `experimental.inlineRouteRules: true`): `defineRouteRules({ prerender: true })` in the page. Not applied to pages with regex params, partial segments or repeatable params: put those in `nuxt.config`.

Hybrid rendering is not available with `nuxt generate`.

## Lazy loading and lazy hydration

```vue
<template>
  <!-- code-split: only downloaded when rendered -->
  <LazyProjectChart v-if="showChart" />

  <!-- SSR'd, but hydrated later -->
  <LazyCommentsList hydrate-on-visible />
  <LazyFooterNewsletter hydrate-on-idle />
  <LazyMegaMenu hydrate-on-interaction="mouseover" />
  <LazyMobileFilters hydrate-on-media-query="(max-width: 768px)" />
  <LazyPromoBanner :hydrate-after="2000" />
  <LazyEditor :hydrate-when="isReady" />
  <LazyStaticFooter hydrate-never />
</template>
```

- Any prop change on a lazily hydrated component hydrates it immediately.
- For large below-the-fold data, combine `hydrate-on-visible` with `useFetch(..., { serialize: false })` (4.6+) to keep it out of the payload.
- Mostly-static content: prerender + `noScripts` + server components (`.server.vue`) + lazy hydration.

## Performance checklist

- Use `<NuxtLink>` (prefetches on visibility/interaction); `<NuxtImg>` / `<NuxtPicture>` via `@nuxt/image`; fonts via `@nuxt/fonts` (auto-registered by Nuxt UI); third-party scripts via `@nuxt/scripts`.
- Don't overuse plugins; prefer composables. Async plugins: `parallel: true`. Plugins run during hydration and block it.
- Keep payloads small: `pick` / `transform` / `serialize: false`.
- Don't load everything at once: `Lazy` components, `server: false` + `lazy` for non-critical data.
- Analyze bundles with `npx nuxt analyze`; inspect payload and hydration in Nuxt DevTools.
- `ui.experimental.componentDetection: true` (Nuxt UI) to generate CSS only for components you use.

## Testing Nuxt 5 changes early

`future: { compatibilityVersion: 5 }` (4.2+) opts into Nuxt 5 behavior (e.g. `clearNuxtState` resets to init, typed runtime-config env conversion). Nitro v3 can be tried from 4.7. Only enable if the team has decided to; server code should already use `nuxt/server` imports (see `nuxt-server` skill).
