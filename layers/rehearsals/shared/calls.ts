// What the call routes take (part 4, "Routes"): making or changing a rehearsal call, its room or place.
import { z } from 'zod'

const id = z.string().min(1).max(40) // not-policy: an id's length
const instant = z.number().int().positive()
const words = (max: number) => z.string().trim().max(max).nullish().transform(v => v || null)

const fields = {
  kindTermId: id,
  title: words(120), // not-policy: part 2's bound
  startsAt: instant,
  endsAt: instant,
  // C3: exactly one of a bookable room and a place in words.
  bookableId: id.nullish().transform(v => v ?? null),
  place: words(200), // not-policy: part 2's bound
  notes: words(2000), // not-policy: part 2's bound
  privateNotes: words(2000), // not-policy: part 2's bound
}
const onePlace = (v: { bookableId: string | null, place: string | null }) => (v.bookableId === null) !== (v.place === null)
const ONE_PLACE = { message: 'Choose a room, or say where it is.', path: ['place'] }

export const callInput = z.object({ productionId: id, ...fields }).strict().refine(onePlace, ONE_PLACE)
export type CallInput = z.infer<typeof callInput>

export const callChange = z.object(fields).strict().refine(onePlace, ONE_PLACE)
export type CallChange = z.infer<typeof callChange>

export const cancelInput = z.object({ note: z.string().trim().min(1).max(300) }).strict() // not-policy: part 2's bound

export const scheduleInput = z.object({
  firstDate: z.string().regex(/^\d{4}-\d\d-\d\d$/),
  lastDate: z.string().regex(/^\d{4}-\d\d-\d\d$/),
  defaultBookableId: id.nullish().transform(v => v ?? null),
  defaultPlace: words(200), // not-policy: part 2's bound
  defaultStart: z.string().regex(/^[0-2]\d:[0-5]\d$/).nullish().transform(v => v ?? null),
  defaultLengthMinutes: z.number().int().positive().nullish().transform(v => v ?? null),
  teamSees: z.enum(['full', 'own']).nullish().transform(v => v ?? null),
}).strict().refine(v => v.lastDate >= v.firstDate, { message: 'The last day is on or after the first.', path: ['lastDate'] })
export type ScheduleInput = z.infer<typeof scheduleInput>

export interface CallAnswer { callId: string, roomState: 'none' | 'requested' | 'confirmed' | 'lost' }
