// VL5 (C-64): a production page whose dates play a video lists only the switched-on hosts' player
// origins as frames it may load; other pages add none. A later in-app navigation keeps the first page's header.
import { defineEventHandler, getHeader, getRequestURL, setResponseHeader } from 'h3'
import { runInContext, type KitEnv } from '#kit'
import { requestCache } from '#kit/route'
import { productionFramePolicy } from '#modules/core'
import { productionBase } from '../shape'

const PAGE = /^\/([\w-]+)\/([^/]+)\/?$/

export default defineEventHandler(async (event) => {
  if (event.method !== 'GET' || !(getHeader(event, 'accept') ?? '').includes('text/html')) return
  const match = PAGE.exec(getRequestURL(event).pathname)
  const env = (event.context as { cloudflare?: { env?: KitEnv } }).cloudflare?.env
  if (!match || !env?.DB) return
  const policy = await runInContext({ env, cache: requestCache(event) }, async () => {
    if (!['whats-on', 'shows', await productionBase()].includes(match[1]!)) return null
    return productionFramePolicy(decodeURIComponent(match[2]!))
  }).catch(() => null) // a malformed address is the page's own not-found, with no header to add
  if (policy) setResponseHeader(event, 'content-security-policy', policy)
})
