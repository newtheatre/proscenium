// C2: "This season is a festival" switched off, for a draft never announced.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { festivalFor, removeFestival } from '../../../../festivals'
import { emptyInput } from '../../../../inputs'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: emptyInput }, async (event, { actor, unit }) => {
  removeFestival(unit, await festivalFor(actor, getRouterParam(event, 'id', { decode: true }), 'festival.festival.manage'))
  return { removed: true }
})
