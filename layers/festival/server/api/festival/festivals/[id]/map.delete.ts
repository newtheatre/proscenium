// The festival map taken down; the home page and the acts' panel show none.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { festivalFor } from '../../../../festivals'
import { emptyInput } from '../../../../inputs'
import { removeMap } from '../../../../map'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: emptyInput }, async (event, { actor, unit }) => {
  await removeMap(unit, await festivalFor(actor, getRouterParam(event, 'id'), 'festival.festival.manage'))
  return { ok: true }
})
