// C2's Days section (FE-01, FS-6): the festival's days as a whole set.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { festivalFor } from '../../../../festivals'
import { daysInput } from '../../../../inputs'
import { saveDays } from '../../../../layout'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: daysInput }, async (event, { input, actor, unit }) => {
  await saveDays(unit, await festivalFor(actor, getRouterParam(event, 'id', { decode: true }), 'festival.festival.manage'), input.days)
  return { saved: true }
})
