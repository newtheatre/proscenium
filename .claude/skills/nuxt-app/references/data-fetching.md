# Data fetching: Nuxt 4.7 reference

Condensed from nuxt.com docs (tag v4.7.1): Getting Started › Data Fetching, API › useFetch / useAsyncData / createUseFetch / defineUseFetchAddon.

## Which tool

| Situation | Use |
|---|---|
| Initial page/component data from an HTTP endpoint | `useFetch(url, opts)` |
| Initial data from a non-HTTP source (CMS SDK, several calls combined, custom client) | `useAsyncData(key, (nuxtApp, { signal }) => ..., opts)` |
| User-triggered request (submit, click, delete) | `$fetch` |
| Same defaults reused everywhere (baseURL, auth header) | `createUseFetch` / `createUseAsyncData` in `app/composables/` |
| Data needed once to seed global state | `await callOnce(async () => { state.value = await $fetch(...) })` |

`useFetch(url)` ≈ `useAsyncData(url, () => event.$fetch(url))`. Both forward server-fetched data to the client in the payload so the client doesn't fetch again during hydration. On the server, `useFetch` with a relative URL proxies the user's cookies/headers (via `useRequestFetch`); a bare `$fetch` in SSR does not.

Only call `useFetch` / `useAsyncData` at the top level of `setup`, a composable, a plugin or route middleware: not inside event handlers or `onMounted` (use `$fetch` there).

## `await` vs `lazy`

- Awaiting does **not** change the SSR HTML (the server always waits). It changes client navigation: awaited calls block navigation until data arrives; code after the call can rely on `data`.
- `lazy: true` / `useLazyFetch` / `useLazyAsyncData`: navigation proceeds immediately; you must render the `pending` state. Prefer `lazy` over simply not awaiting: it states the intent.
- `server: false`: client-only; data stays `undefined` until after hydration even if awaited. Combine with `lazy` for non-SEO data (comments, activity feeds).
- `immediate: false`: nothing runs until `execute()`; `status` starts at `idle`.

## Options (all accept refs/getters unless noted)

| Option | Default | Notes |
|---|---|---|
| `key` (`useAsyncData` first arg) | auto from call site | Always set explicitly in shared composables; can be a ref/computed/getter (reactive key → auto refetch, old entry cleaned up). |
| `method`, `query`/`params`, `body`, `headers`, `baseURL` | - | Reactive values are watched and refetch automatically. |
| `server` | `true` | `false` = client only. |
| `lazy` | `false` | Don't block navigation. |
| `immediate` | `true` | `false` = wait for `execute()`. |
| `default` | - | Factory for `data` before resolve and after `clear()`. |
| `transform` | - | Reshape result before it is stored. |
| `pick` | - | Keep only listed keys in the payload. `pick`/`transform` don't reduce what is fetched, only what is serialized. |
| `watch` | auto | Extra sources to refetch on; `false` disables auto-watching of reactive options. |
| `deep` | `false` | `data` is a `shallowRef`; mutate by replacing, or set `true`. |
| `dedupe` | `'cancel'` | `'defer'` = keep the in-flight request instead of cancelling it. |
| `getCachedData` | payload during hydration | Return cached data to skip a fetch (e.g. TTL cache via `nuxtApp.payload.data[key]`). |
| `timeout` (4.2+) | none | ms before abort. |
| `enabled` (4.5+) | `true` | Barrier: while `false`, initial fetch, `refresh/execute` and watchers are all blocked; switching to `false` cancels in-flight. Re-enabling does **not** refetch on its own. Use for "wait until the user picked X". |
| `serialize` (4.6+) | `true` | `false` keeps server data out of `__NUXT_DATA__`; the client refetches after hydration if rendered. Pair with lazy hydration (`hydrate-on-visible`) for big below-the-fold data. |
| `middleware` (4.6+) | - | `[(next, { signal }) => ...]` wrappers around the handler (logging, retry, auth refresh). First entry is outermost. |
| `$fetch` | global | Custom `$fetch` instance. |

Options that **must match** across calls sharing a key: `handler`, `deep`, `transform`, `pick`, `getCachedData`, `default`. Options that may differ: `server`, `lazy`, `immediate`, `dedupe`, `watch`. Use different keys for independent instances.

## Return value

`{ data, status, error, refresh, execute, clear }`: `status` is `'idle' | 'pending' | 'success' | 'error'`. `execute` is an alias of `refresh`. `clear()` resets `data` (to `default()`), `error` and `status`, and cancels pending requests.

Global helpers: `refreshNuxtData(key | keys)`, `clearNuxtData(key)`, `useNuxtData(key)` (read cached data elsewhere, e.g. for optimistic updates).

## Reactive URLs

```ts
// ✅ getter URL: refetches when id changes
const { data } = await useFetch(() => `/api/users/${id.value}`)
// ✅ reactive query
const { data } = await useFetch('/api/users', { query: { id } })
// ❌ string built once: watch: [id] refetches the SAME url
const { data } = await useFetch(`/api/users/${id.value}`, { watch: [id] })
```

## Parallel requests

```ts
const { data } = await useAsyncData('dashboard', async (_nuxtApp, { signal }) => {
  const [stats, projects] = await Promise.all([
    $fetch('/api/stats', { signal }),
    $fetch('/api/projects', { signal })
  ])
  return { stats, projects }
})
```

## Optimistic update with rollback

```ts
// composables at setup time, not inside the handler (context is lost after an await)
const toast = useToast()
const { data: todos } = useNuxtData<Todo[]>('todos')
async function toggle(todo: Todo) {
  const previous = todos.value
  todos.value = todos.value?.map(t => t.id === todo.id ? { ...t, done: !t.done } : t) // replace, shallow ref
  try {
    await $fetch(`/api/todos/${todo.id}`, { method: 'PATCH', body: { done: !todo.done } })
  } catch {
    todos.value = previous
    toast.add({ title: 'Could not update task', color: 'error' })
  }
}
```

## Custom fetch composables (4.4+, addons 4.6+)

`createUseFetch` / `createUseAsyncData` are compiler macros: export them from a scanned directory such as `app/composables/`.

```ts
// app/composables/useApi.ts
// Static defaults
export const useNuxtApi = createUseFetch({ baseURL: 'https://api.nuxt.com' })

// Function form ("override mode"): runs at each call site, so composables such as
// useRuntimeConfig()/useNuxtApp() are allowed. Returned values override the caller's;
// spread callerOptions last if the caller should be able to override them.
export const useApi = createUseFetch(callerOptions => ({
  baseURL: useRuntimeConfig().public.apiBase,
  ...callerOptions
}))
```

- Pass `routes: {} as MyRoutes` (4.6+) to type a third-party API (`Endpoint`, `DynamicParam` from `nuxt/app`).
- Reusable behavior (auth header, refresh-on-focus, extra return values) goes in `defineUseFetchAddon({ setup(options) { ... } })` and is passed as `addons: [...]`. Custom options are typed with `UseFetchAddonOptions<{ ... }>`.

## Headers and cookies

- Relative-URL `useFetch` on the server forwards client cookies automatically.
- For `$fetch` during SSR, use `useRequestFetch()` or `useRequestHeaders(['cookie'])`.
- Never proxy `host`, `accept`, `content-length`, `content-type`, `x-forwarded-*`, `cf-*` to external APIs.
- To pass `set-cookie` from an internal call back to the browser, use `$fetch.raw` + `appendResponseHeader(event, 'set-cookie', ...)` with `useRequestEvent()`.

## Serialization

- `useAsyncData` payloads use `devalue` (Dates, Maps, refs survive).
- Data from API routes is JSON-serialized: a `Date` returned by `server/api` arrives as a string. The return type is adjusted accordingly; convert on the client or use a custom serializer.
