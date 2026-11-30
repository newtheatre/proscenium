// PP-17 with P1: a candidate dropped on an offered slot is pencilled at its runs, against the board's version (P8).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requirePlan } from '../../../../../../plans'
import { pencilInSlot, slotPencilInput } from '../../../../../../pencils'

export default defineRoute({
  ability: 'programme-planning.placement.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: slotPencilInput,
}, async (event, { input, record, unit }) => ({ pencilIds: await pencilInSlot(unit, await requirePlan(record!.id), getRouterParam(event, 'slot'), input) }))
