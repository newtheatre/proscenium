// Puts some or all of a staff hold's places back on sale (BO-36).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { releaseStaffHold } from '../../../../../../staff-holds'

export default defineRoute({
  ability: 'box-office.hold.manage',
  record: event => ['core.performance', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({ places: z.number().int().min(1).max(5000).optional() }).strict(), // not-policy: more seats than any house holds
}, async (event, { record, input, unit }) => releaseStaffHold(unit.view(), record!.id, getRouterParam(event, 'holdId', { decode: true })!, input.places))
