// Screen 14a: what a seat contest may fill, with the seats, candidate rules and term each gives.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { LIMITS } from '../../../shared/elections'
import { subjectOptions } from '../../subjects'

export default defineRoute({
  ability: 'elections.election.manage',
  rateLimit: 'default',
  input: z.object({ q: z.string().trim().max(LIMITS.title).optional() }),
}, async (_event, { input }) => ({ subjects: await subjectOptions(input.q || undefined) }))
