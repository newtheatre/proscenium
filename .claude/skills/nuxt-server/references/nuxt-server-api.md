# `nuxt/server` API reference (Nuxt 4.6+/4.7)

Condensed from nuxt.com docs at tag v4.7.1: Guide › Server Imports and Upgrade › Moving to `nuxt/server`.

## Exports

| Import | Purpose |
|---|---|
| `defineHandler` (4.7) / `defineEventHandler` (alias, 4.6) | Define a handler. Preserves the return type, which types `$fetch`/`useFetch` calls to the route. |
| `createError`, `isNuxtError` | Build / detect HTTP errors (`{ status, statusText, message, data }`). |
| `getRequestURL`, `getRequestHost`, `getRequestProtocol` | Request URL parts. `{ xForwardedHost: true, xForwardedProto: true }` only behind a trusted proxy. |
| `getRequestHeader`, `getRequestHeaders` | Read request headers. |
| `getRouterParam`, `getRouterParams` | Dynamic segments, **raw as in the URL**; pass `{ decode: true }` to decode. |
| `getRequestIP` | Client IP; `{ xForwardedFor: true }` to trust the header (trusted proxy only). |
| `getQuery`, `getValidatedQuery` | Query string, optionally validated with a Standard Schema or `(value) => value | true | false`. |
| `readBody`, `readValidatedBody` | Parsed body, optionally validated. Invalid → `400` with `data.issues`; `onError` to customize. |
| `getCookie`, `parseCookies`, `setCookie`, `deleteCookie` | Cookies. |
| `setResponseStatus` | Status code and reason. |
| `handleCors` | CORS headers + preflight. Returns the preflight `Response` or `false`. |
| `sendRedirect` | Returns the redirect body: `return sendRedirect(event, '/login')`. |
| `serverFetch` | In-process fetch of an app route (relative to `app.baseURL`), forwards `cookie` and `authorization`; returns a `Response`. |
| `useSession`, `getSession`, `updateSession`, `clearSession` | Sealed `nuxt-session` cookie (secret from `appSecret` / `NUXT_APP_SECRET`, or a ≥32-char `password`). |
| `deriveSecret(purpose)` | Purpose-specific 32-byte hex secret derived from `appSecret`. |
| `getRouteRules`, `matchRouteRules` | Route rules for this or another path. |
| `useRuntimeConfig` | Runtime config (no per-request form). |
| `useServerHooks` | Runtime hooks such as `render:html`. |
| `useAppConfig` | App config (per-request copy when passed the event). |

Types: `RequestEvent`, `RequestEventContext`, `NuxtRequestEvent`, `EventHandler`, `AppRouteRules`, `ServerRoutes`, `CorsOptions`, `ValidateResult`, `NuxtError`, `NuxtErrorDetails`, `NuxtErrorJSON`, `NuxtErrorLike`.

These names are **not** auto-imported on Nuxt 4 (the auto-imported ones are h3's). Import them explicitly.

## The event

```ts
interface RequestEvent {
  readonly req: Request                 // standard Request: await event.req.json(), .formData(), .text()
  url: URL                              // event.url.pathname, event.url.searchParams
  readonly res: { status?: number, statusText?: string, readonly headers: Headers }
  readonly context: RequestEventContext // set by server middleware, e.g. event.context.user
}
```

A handler may return a JSON-serializable value, a `Response` (headers from `event.res.headers` are merged, `set-cookie` kept from both) or a `ReadableStream`.

## Differences from h3 v1 (auto-imported) helpers

| h3 v1 | `nuxt/server` |
|---|---|
| `sendRedirect(event, url)` sends the response | returns the body: `return sendRedirect(event, url)` |
| router params decoded | raw; `{ decode: true }` to decode |
| `handleCors` returns `true` on preflight | returns the preflight `Response` or `false`: `const pre = handleCors(event, opts); if (pre) return pre` |
| `handleCors` origin as a single string | `'*'`, `'null'`, array of origins/patterns, or a function; `maxAge` is a string of seconds |
| validated readers take a function | take a Standard Schema or a function |
| `createError({ statusCode, statusMessage })` | `createError({ status, statusText })` |
| `isError` | `isNuxtError` |
| h3 sessions (`h3` cookie, explicit password) | `nuxt-session` cookie, `appSecret`-derived; not interchangeable |
| `useRuntimeConfig(event)` | `useRuntimeConfig()` |
| global `$fetch` | `serverFetch(event, path)` for app routes; `fetch` for external URLs (check `response.ok`, call `.json()`) |
| `event.path` | `event.url.pathname` |
| `event.node` | `event.req` / `event.res` |
| `get/set/append/removeResponseHeader` | `event.res.headers.get/set/append/delete` |
| `getMethod`, `isMethod`, `assertMethod` | compare `event.req.method` |
| `readMultipartFormData` | `await event.req.formData()` |
| `readRawBody`, `getRequestWebStream` | `await event.req.arrayBuffer()` / `.text()`, `event.req.body` |

## `NUXT_E8012`

A 500 starting with `[NUXT_E8012]` means a `nuxt/server` helper (`readValidatedBody`, `getValidatedQuery`, `handleCors`, `useSession`, …) received an h3 event: the handler was defined with the auto-imported h3 `defineEventHandler`. Import `defineHandler` from `nuxt/server`.

## Application secret

Set `NUXT_APP_SECRET` (≥ 32 characters, not digits only: on Nuxt 4 an all-digit value is parsed as a number). `deriveSecret` and sessions throw a 500 naming the variable when it is missing or too short.

## Server middleware pattern (auth context)

Requires `NUXT_APP_SECRET`: without it this middleware turns every request, including page renders, into a 500.

```ts
// server/middleware/auth.ts
import { defineHandler, getSession } from 'nuxt/server'

export default defineHandler(async (event) => {
  const session = await getSession<{ userId?: string }>(event)
  if (session.data.userId) {
    event.context.userId = session.data.userId
  }
  // no return value: middleware must not respond
})
```

```ts
// server/utils/require-user.ts
import { createError } from 'nuxt/server'
import type { RequestEvent } from 'nuxt/server'

export function requireUserId(event: RequestEvent): string {
  const id = event.context.userId as string | undefined
  if (!id) throw createError({ status: 401, statusText: 'Unauthorized' })
  return id
}
```
