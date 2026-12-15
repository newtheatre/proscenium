// What a closure is given as, shared by saving one and asking what it would cover.
import { z } from 'zod'

const DATE = /^\d{4}-\d{2}-\d{2}$/ // not-policy: a date's shape
const LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/ // not-policy: a local date and time's shape

export const closureInput = z.object({
  venueId: z.string().nullable().optional(),
  spaceId: z.string().nullable().optional(),
  title: z.string().trim().min(1).max(120), // not-policy: a closure title's bounds
  allDay: z.boolean(),
  from: z.string(),
  to: z.string(),
  blocksPerformances: z.boolean().optional(),
}).refine(v => (v.allDay ? DATE : LOCAL).test(v.from) && (v.allDay ? DATE : LOCAL).test(v.to), { message: 'Give dates for a whole-day closure, or dates and times otherwise.', path: ['from'] })
