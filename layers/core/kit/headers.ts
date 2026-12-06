// Sets several response headers at once; Nitro v3 has no helper for it (h3 v2 keeps them on event.res).
import type { RequestEvent } from 'nuxt/server'

export function setResponseHeaders(event: RequestEvent, headers: Record<string, string>): void {
  for (const [name, value] of Object.entries(headers)) event.res.headers.set(name, value)
}
