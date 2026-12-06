// C2: one festival with its season, days and columns, for holders of manage or preview on its season.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { festivalFor, viewFestival } from '../../../../festivals'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (event, { actor }) => {
  const row = await festivalFor(actor, getRouterParam(event, 'id', { decode: true }), 'festival.timetable.preview')
  return viewFestival(actor, row)
})
