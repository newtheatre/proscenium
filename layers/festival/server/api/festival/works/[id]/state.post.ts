// WK-2 to WK-4: a work shown, withdrawn or shown again.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { workMoveInput } from '../../../../inputs'
import { moveWork } from '../../../../works'

export default defineRoute({ ability: 'festival.work.manage', record: event => ['festival.work', getRouterParam(event, 'id')], rateLimit: 'write', input: workMoveInput }, async (_event, { input, record, unit }) => {
  await moveWork(unit, record!.id, input.to)
  return { ok: true }
})
