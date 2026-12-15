// Applies a rota template to picked nights at several venues at once, from the grid (FH-48): a batch
// for each venue, all made in one unit, so either every batch is made or none is.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { makeBatches } from '../../../grid'

const TIME = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) // not-policy: a 24-hour time's shape
const ID = z.string().min(1).max(40) // not-policy: shape bound

export default defineRoute({
  ability: 'front-of-house.shift.manage',
  rateLimit: 'write',
  idempotent: true,
  input: z.object({
    templateId: ID,
    title: z.string().trim().min(1).max(80), // not-policy: shape bound, as the table's CHECK
    callTime: TIME,
    endTime: TIME,
    crewCallId: ID.nullish(),
    signUp: z.boolean().optional(),
    venues: z.array(z.object({
      venueId: ID,
      spaceId: ID.nullish(),
      days: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(1).max(31), // not-policy: the table's bound on a batch's days
    }).strict()).min(1).max(20), // not-policy: shape bound, more venues than a theatre keeps
  }).strict(),
}, async (_event, { input, actor, unit }) => {
  const batches = await makeBatches(unit.view(), input, actor.accountId!)
  return { batches, made: batches.reduce((n, b) => n + b.shiftIds.length, 0) }
})
