// Renames a staff hold, or moves or clears the time its places go back on sale (BO-36).
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { changeStaffHold } from '../../../../../../staff-holds'

export default defineRoute({
  ability: 'box-office.hold.manage',
  record: event => ['core.performance', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({
    label: z.string().trim().min(1).max(80).optional(), // not-policy: box_office_holds.label's longest
    endsAt: z.number().int().nullable().optional(),
  }).strict(),
}, async (event, { record, input, unit }) => {
  await changeStaffHold(unit.view(), record!.id, getRouterParam(event, 'holdId')!, input)
  return { ok: true }
})
