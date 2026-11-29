// P2: one festival day's performances by column (TT-2, TT-3).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { dayOf, festivalBySlug } from '../../../../../timetable'

export default defineRoute({ public: true, rateLimit: 'default' }, async (event, { actor }) => {
  const festival = await festivalBySlug(getRouterParam(event, 'slug', { decode: true }) ?? '', actor)
  return dayOf(festival, getRouterParam(event, 'date', { decode: true }) ?? '')
})
