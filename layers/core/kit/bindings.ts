// The Worker's bindings and execution context, read from the request as Nitro v3 documents:
// `event.req.runtime.cloudflare`. Absent while prerendering, which has no database.
import type { KitEnv } from './context'

interface CloudflareRuntime { env?: KitEnv, context?: { waitUntil(promise: Promise<unknown>): void } }

function runtimeOf(event: unknown): CloudflareRuntime | undefined {
  return (event as { req?: { runtime?: { cloudflare?: CloudflareRuntime } } } | undefined)?.req?.runtime?.cloudflare
}

// A page's server render, and Nuxt Content, call the Worker through Nitro's in-process fetch, whose
// requests carry no runtime of their own. The first request from outside leaves its bindings here
// (the Worker's bindings are the same for every request) for those to take up.
let ambient: KitEnv | undefined

/** Learns the bindings from a request that came from outside, and gives them to one made inside the Worker. */
export function inheritRuntime(event: unknown): void {
  const own = runtimeOf(event)?.env
  if (own?.DB) ambient = own
  else if (ambient) (event as { req: { runtime?: object } }).req.runtime = { name: 'cloudflare', cloudflare: { env: ambient } }
}

export function bindings(event: unknown): KitEnv | undefined {
  const env = runtimeOf(event)?.env ?? ambient
  return env?.DB ? env : undefined
}

export function waitUntilOf(event: unknown): ((promise: Promise<unknown>) => void) | undefined {
  const context = runtimeOf(event)?.context
  return context ? promise => context.waitUntil(promise) : undefined
}
