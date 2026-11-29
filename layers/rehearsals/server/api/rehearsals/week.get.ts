// C2: every production's rehearsal calls in the seven days from `from`, for site-wide schedule viewers.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { callsInWeek } from '../../console-week'

export default defineRoute({
  ability: 'rehearsals.schedule.view',
  rateLimit: 'default',
  input: z.object({ from: z.iso.date() }),
}, async (_event, { input }) => ({ calls: await callsInWeek(input.from) }))
