// PL-9: the festival's public calendar feed; also answered at /festival/<slug>.ics.
import { setResponseHeaders } from '#kit/headers'
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { festivalFeed } from '../../../../feed'

export default defineRoute({ public: true, module: 'festival', rateLimit: 'default' }, async (event, { unit }) => {
  const file = await festivalFeed(unit, getRouterParam(event, 'slug', { decode: true }) ?? '')
  setResponseHeaders(event, { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'public, max-age=300' })
  return file
})
