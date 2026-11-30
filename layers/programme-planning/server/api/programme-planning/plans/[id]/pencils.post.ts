// PP-12 and rule P1: a candidate pencilled in a space for its running time, against the board's version (P8).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { addPencil, pencilInput } from '../../../../pencils'
import { requirePlan } from '../../../../plans'

export default defineRoute({
  ability: 'programme-planning.placement.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: pencilInput,
}, async (_event, { input, record, unit }) => ({ pencilId: await addPencil(unit, await requirePlan(record!.id), input) }))
