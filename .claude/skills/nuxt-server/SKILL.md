---
name: nuxt-server
description: Nuxt 4.7 server-side conventions: API routes and server routes in server/, the portable nuxt/server import surface (defineHandler, readValidatedBody, getValidatedQuery, createError, useSession), validation with Standard Schema, runtime config, server utils and the shared/ directory. Use when creating or editing anything under server/ or shared/, adding an API endpoint, handling auth/sessions on the server, or fixing NUXT_E8012 errors.
paths: "layers/*/server/**, layers/*/shared/**, site/server/**, shared/**"
metadata:
  nuxt: "4.7.x (docs pinned at tag v4.7.1)"
---

# Nuxt 4.7: server conventions

> **In this repository** routes are written with the kit's `defineRoute` (`#kit`), validated with zod, and every change commits through the kit's unit of work (see CLAUDE.md and `docs/kit/README.md`). Use this skill for general Nuxt and h3 behaviour; where it differs from the kit, the kit wins.

Source: nuxt.com docs at tag v4.7.1: Directory Structure › server / shared, Guide › Server Imports, Upgrade › Moving to `nuxt/server`.

## The rule for new server code

**Import handlers and helpers explicitly from `nuxt/server`.** It ships from Nuxt 4.6 (`defineHandler` from 4.7) and keeps the same file working on Nuxt 5 / Nitro v3. The auto-imported names in `server/` are h3 v1's and pass a different event: mixing them causes `[NUXT_E8012]` 500s.

```ts
// server/api/projects/[id].get.ts
import { defineHandler, getRouterParam, createError } from 'nuxt/server'

export default defineHandler(async (event) => {
  const id = getRouterParam(event, 'id', { decode: true })
  const project = await findProject(id)          // from server/utils (auto-imported)
  if (!project) {
    throw createError({ status: 404, statusText: 'Not Found' })
  }
  return project satisfies ProjectDTO            // type from shared/types: annotate the value, not the handler
})
```

```ts
// server/api/projects.post.ts
import { defineHandler, readValidatedBody, setResponseStatus } from 'nuxt/server'
import { z } from 'zod'

const CreateProject = z.object({ name: z.string().min(1).max(80), visibility: z.enum(['private', 'team']) })

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, CreateProject) // invalid → 400 with data.issues
  const project = await createProject(input)
  setResponseStatus(event, 201)
  return project
})
```

## File conventions

| Path | Becomes |
|---|---|
| `server/api/foo.ts` | `/api/foo` (any method) |
| `server/api/foo.get.ts`, `.post.ts`, `.patch.ts`, `.delete.ts` | method-specific; others → 405 |
| `server/api/foo/index.get.ts` | `GET /api/foo` (namespacing) |
| `server/api/users/[id].ts`, `[...slug].ts` | dynamic / catch-all |
| `server/routes/sitemap.xml.ts` | `/sitemap.xml` (no `/api` prefix) |
| `server/middleware/*.ts` | runs on every request; must not return a response: only read/extend `event.context` or throw |
| `server/plugins/*.ts` | Nitro plugins (`defineNitroPlugin` from `nitropack/runtime`) |
| `server/utils/*.ts` | auto-imported in server code |
| `server/types/*.ts` | types auto-imported in server code only |
| `shared/utils/*.ts`, `shared/types/*.ts` | auto-imported in app **and** server; no Vue or Nitro imports allowed |

Use `#server/...` for imports inside `server/` (4.3+) and `#shared/...` for non-auto-imported shared files. Never import `nuxt/server` (or anything in `server/`) from `app/` or `shared/`: the build fails.

## Always

1. **Validate every input**: body, query and params: with a Standard Schema (Zod, Valibot, ArkType) via `readValidatedBody` / `getValidatedQuery`. Put schemas used by both the form and the endpoint in `shared/utils/` so `UForm :schema` and the handler share one source of truth.
2. **Authorize in the handler**, not just in route middleware or route rules.
3. **Errors:** `createError({ status, statusText, message?, data? })`. Uncaught errors become 500: never leak stack traces or internal messages in `message`.
4. **Return plain JSON-serializable values** (or a `Response` / `ReadableStream`). `Date`s arrive on the client as strings.
5. **Secrets via runtime config:** `runtimeConfig: { apiToken: '' }` overridden by `NUXT_API_TOKEN`. In `nuxt/server`, `useRuntimeConfig()` takes no event.
6. **Response headers:** `event.res.headers.set(...)` (standard `Headers`).
7. **Calling your own routes from the server:** `serverFetch(event, '/api/x')` returns a `Response`. For external URLs use `fetch` and check `response.ok`.
8. **Sessions:** `useSession` / `getSession` / `updateSession` / `clearSession` from `nuxt/server` seal a `nuxt-session` cookie with a secret derived from `NUXT_APP_SECRET` (≥ 32 chars). Max 4096 bytes: store an id, not data. **If session helpers run in `server/middleware/`, every request (pages included) returns 500 until `NUXT_APP_SECRET` is set**: add it to `.env` and to every deploy environment in the same change.
9. **Client IP:** `getRequestIP(event)` trusts no forwarded headers by default; pass `{ xForwardedFor: true }` only behind a proxy you control that overwrites the header.

## When `nuxt/server` isn't enough

Import `defineEventHandler` **and** the helpers from `h3` (or `nitropack/runtime`) for that file only: don't mix with `nuxt/server` helpers in the same handler:

- `readMultipartFormData`, `readRawBody`, `proxyRequest`, `event.node`, `event.waitUntil` → `h3`
- `defineCachedEventHandler`, `defineCachedFunction`, `useStorage`, `useDatabase`, tasks, `defineNitroPlugin` → `nitropack/runtime`
- `lazyEventHandler` → `h3`

Full helper table and h3-v1 differences (`sendRedirect` returns, router params not decoded by default, `handleCors` returns a `Response`, etc.): [references/nuxt-server-api.md](references/nuxt-server-api.md).

## Existing code using auto-imported h3 helpers

Leave working files alone unless asked. When touching a handler, migrate the whole file at once: add the `nuxt/server` import, switch `statusCode/statusMessage` → `status/statusText`, `useRuntimeConfig(event)` → `useRuntimeConfig()`, `event.path` → `event.url.pathname`.
