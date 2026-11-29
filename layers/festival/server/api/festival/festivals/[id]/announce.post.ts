// FS-2 by hand: the timetable goes public.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { festivalFor } from '../../../../festivals'
import { emptyInput } from '../../../../inputs'
import { announce } from '../../../../states'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: emptyInput }, async (event, { actor, unit }) => {
  await announce(unit, await festivalFor(actor, getRouterParam(event, 'id'), 'festival.festival.manage'))
  return { done: true }
})
