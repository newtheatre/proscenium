# Routing, SEO, errors and accessibility: Nuxt 4.7 reference

Condensed from nuxt.com docs (tag v4.7.1): Directory Structure › pages / layouts / middleware / error, Getting Started › Routing / SEO and Meta / Error Handling, Best Practices › Accessibility.

## Pages

- File-based: `app/pages/users/[id].vue` → `/users/:id`; `[[optional]]`, `[...slug]` catch-all.
- Route groups: `app/pages/(marketing)/about.vue` → `/about`; group names in `route.meta.groups` (4.3+).
- Named views (4.5+): `child@sidebar.vue` beside `child.vue` renders into `<NuxtPage name="sidebar" />` in the parent. `definePageMeta` is read from the default file only.
- Page meta:

```ts
definePageMeta({
  layout: 'dashboard',
  middleware: ['auth'],          // named middleware from app/middleware/auth.ts
  validate: route => /^\d+$/.test(String(route.params.id)),
  keepalive: false
})
```

## Layouts

- `app/layouts/default.vue` applies automatically; others via `definePageMeta({ layout })`, `setPageLayout('name', props)` (props 4.3+), or the `appLayout` route rule (4.3+).
- Layouts render `<slot />`. Wrap with `<NuxtLayout>` in `app.vue`:

```vue
<!-- app/app.vue -->
<template>
  <UApp>
    <NuxtRouteAnnouncer />
    <NuxtLoadingIndicator />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
```

## Route middleware

```ts
// app/middleware/auth.ts
export default defineNuxtRouteMiddleware((to) => {
  const { loggedIn } = useUserSession() // or your own useState-based composable
  if (!loggedIn.value) {
    return navigateTo({ path: '/login', query: { redirect: to.fullPath } })
  }
})
```

- Return `navigateTo()` to redirect, `abortNavigation()` to stop. `.global.ts` suffix runs on every route.
- Middleware is UX, not security. Always authorize in `server/` handlers too.

## SEO and head

```ts
// app/app.vue
useHead({
  htmlAttrs: { lang: 'en' },
  titleTemplate: t => (t ? `${t} · Acme` : 'Acme')
})

// any page
useSeoMeta({
  title: 'Projects',
  description: 'All projects in your workspace.',
  ogTitle: 'Projects',
  ogDescription: 'All projects in your workspace.',
  ogImage: '/og/projects.png',
  twitterCard: 'summary_large_image'
})
```

- `useSeoMeta` is typed (avoids `name` vs `property` mistakes); getters keep values reactive: `title: () => project.value?.name`.
- `useHeadSafe` for anything derived from user input (strips `innerHTML`, `http-equiv`, unsafe attributes).
- `useServerSeoMeta` for meta that never changes on the client.

## Errors

```ts
// page/component
if (!data.value) throw createError({ status: 404, statusText: 'Not Found' })
// client: non-fatal unless fatal: true
throw createError({ status: 500, message: 'Could not load billing', fatal: true })
```

- Use `status` / `statusText` (short, ASCII). Longer or localized text goes in `message`. `cause` is shown only in development.
- `app/error.vue` receives `error: NuxtError`; recover with `clearError({ redirect: '/' })`. The error page is a separate page load: middleware runs again (check `useError()` there).
- Scoped recovery: `<NuxtErrorBoundary>` with an `#error="{ error, clearError }"` slot; global hook: `nuxtApp.hook('vue:error', ...)` in a plugin.
- In-page, recoverable failures should not be fatal: show `UAlert` / `UEmpty` with a retry action calling `refresh()`.

Nuxt UI pairing for `app/error.vue`: the `UError` component renders a ready-made error page (see `nuxt-ui` skill).

## Accessibility (what Nuxt changes)

Client-side navigation doesn't reload the document, so the browser doesn't announce new pages or reset focus.

1. **`<NuxtRouteAnnouncer />`** in `app.vue`: announces the new page title. Only useful if every route has a **distinct `<title>`**.
2. **`useRouteAnnouncer().set('12 results found')`** for navigation-like updates (search results).
3. **`<NuxtAnnouncer />` + `useAnnouncer()`** (4.4.2+) for in-page updates: `set(message, 'polite' | 'assertive')` after saves, validation, async results.
4. **Links:** `NuxtLink` renders a real `<a>`; active links get `aria-current="page"`. Query-only differences aren't "active": set `aria-current` yourself. Files in `public/` need `external`.
5. **Focus:** add a skip link (`<a href="#main">Skip to main content</a>`) as the first tab stop and `<main id="main">`. Optionally a `.client.ts` plugin that focuses `#main` (with `tabindex="-1"`) on `router.afterEach` when `to.path !== from.path`. With `UDashboardPanel`/`UMain`, put the id on the main content region.
6. **Scroll:** Nuxt restores scroll and handles hash targets; customize via `app/router.options.ts` `scrollBehavior`.
7. `@nuxt/a11y` (alpha) flags problems during development.

Nuxt UI components (Reka UI based) already handle ARIA roles, focus trapping in overlays and keyboard navigation: don't re-implement them with plain `div`s. Icon-only `UButton`s need `aria-label`.
