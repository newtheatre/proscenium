// FE-17's address, /festival/<slug>.ics, sits among the festival's pages, so a route file there would
// take the pages too; the request is handed to the feed's API route instead.
import { defineEventHandler } from 'nuxt/server'
import feed from '../api/festival/public/[slug]/calendar.get'

const ADDRESS = /^\/festival\/([^/]+)\.ics$/

export default defineEventHandler((event) => {
  if (event.req.method !== 'GET' && event.req.method !== 'HEAD') return
  const slug = ADDRESS.exec(event.url.pathname ?? '')?.[1]
  if (!slug) return
  event.context.params = { ...event.context.params, slug }
  return feed(event)
})
