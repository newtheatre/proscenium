// A work's details changed (FE-10); a shown work for sale keeps its price (WK-2).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { workPatch } from '../../../../inputs'
import { updateWork } from '../../../../works'

export default defineRoute({ ability: 'festival.work.manage', record: event => ['festival.work', getRouterParam(event, 'id')], rateLimit: 'write', input: workPatch }, async (_event, { input, record, unit }) => {
  await updateWork(unit, record!.id, input)
  return { ok: true }
})
