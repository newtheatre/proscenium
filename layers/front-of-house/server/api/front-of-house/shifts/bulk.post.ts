// Adds a draft shift in each of the grid's picked cells (FH-48), alike but for venue, duty and times:
// one unit, so either every shift is added or none is. They confer rostered only, as FH-08's do.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { addOccasionShifts } from '../../../rota'

const ID = z.string().min(1).max(40) // not-policy: shape bound

export default defineRoute({
  ability: 'front-of-house.shift.manage',
  rateLimit: 'write',
  idempotent: true,
  input: z.object({
    title: z.string().trim().min(1).max(80), // not-policy: shape bound, as the table's CHECK
    places: z.number().int().min(1).max(50), // not-policy: shape bound, as the table's CHECK
    briefing: z.string().trim().max(1000).nullish(), // not-policy: shape bound, as the table's CHECK
    signUp: z.boolean().optional(),
    crewCallId: ID.nullish(),
    shifts: z.array(z.object({
      venueId: ID.nullish(),
      dutyId: ID,
      callAt: z.number().int().positive(),
      endsAt: z.number().int().positive(),
    }).strict()).min(1).max(200), // not-policy: shape bound, as the bulk publish's
  }).strict(),
}, async (_event, { input, unit }) => ({ shiftIds: await addOccasionShifts(unit.view(), input) }))
