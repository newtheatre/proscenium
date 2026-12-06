// Holds places back from sale in one part of the house (BO-36), all of them or none, with a label
// and, if given, the time they go back on sale by themselves.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { holdSeats } from '../../../../../staff-holds'

export default defineRoute({
  ability: 'box-office.hold.manage',
  record: event => ['core.performance', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({
    bandId: z.string().min(1).max(64), // not-policy: an id
    places: z.number().int().min(1).max(5000), // not-policy: more seats than any house holds
    label: z.string().trim().min(1).max(80), // not-policy: box_office_holds.label's longest
    endsAt: z.number().int().nullable().default(null),
  }).strict(),
}, async (_event, { record, input, unit }) => holdSeats(unit.view(), { performanceId: record!.id, ...input }))
