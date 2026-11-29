// What the call routes take (part 4, "Routes"): making or changing a rehearsal call, its room or place.
import { z } from 'zod'
import { id, words } from './fields'
import type { CallWarning } from './warnings'

const instant = z.number().int().positive()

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
// U1 and U4: the running order, and people named directly or given their own times. Left out, a
// change keeps the call's lineup as it is.
const lineup = {
  units: z.array(z.object({ unitId: id, atLocal: z.string().regex(/^[0-2]\d:[0-5]\d$/).nullish().transform(v => v ?? null) }).strict()).max(100).optional(), // not-policy: far beyond any call's running order
  // timesOnly gives a unit's person their own times without naming them directly, so they leave with the unit.
  people: z.array(z.object({ accountId: id, fromAt: instant.nullish().transform(v => v ?? null), untilAt: instant.nullish().transform(v => v ?? null), timesOnly: z.boolean().optional() }).strict()).max(300).optional(), // not-policy: far beyond any company
  // N2: removing people already told about the call needs saying so.
  confirmRemoval: z.boolean().optional(),
}
export type Lineup = { units?: { unitId: string, atLocal: string | null }[], people?: { accountId: string, fromAt: number | null, untilAt: number | null, timesOnly?: boolean }[], confirmRemoval?: boolean }

const onePlace = (v: { bookableId: string | null, place: string | null }) => (v.bookableId === null) !== (v.place === null)
const ONE_PLACE = { message: 'Choose a room, or say where it is.', path: ['place'] }

export const callInput = z.object({ productionId: id, ...fields, ...lineup }).strict().refine(onePlace, ONE_PLACE)
export type CallInput = z.infer<typeof callInput>

export const callChange = z.object({ ...fields, ...lineup }).strict().refine(onePlace, ONE_PLACE)
export type CallChange = z.infer<typeof callChange>

// RH-14, U5: a call's lineup on its own; what is left out is kept, so an empty body re-reads its units.
export const lineupChange = z.object(lineup).strict()

// S1: the window a call sheet covers, in local days, and its covering note.
export const sheetInput = z.object({
  coversFrom: z.string().regex(/^\d{4}-\d\d-\d\d$/),
  coversTo: z.string().regex(/^\d{4}-\d\d-\d\d$/),
  message: words(1000), // not-policy: part 2's bound
}).strict().refine(v => v.coversTo >= v.coversFrom, { message: 'The last day is on or after the first.', path: ['coversTo'] })
export type SheetInput = z.infer<typeof sheetInput>

export const sheetPreviewInput = z.object({
  coversFrom: z.string().regex(/^\d{4}-\d\d-\d\d$/),
  coversTo: z.string().regex(/^\d{4}-\d\d-\d\d$/),
  message: z.string().max(1000).optional().transform(v => v?.trim() || null), // not-policy: part 2's bound
}).refine(v => v.coversTo >= v.coversFrom, { message: 'The last day is on or after the first.', path: ['coversTo'] })

/** P5: what issuing a sheet would do, and the message its first person would get. */
export interface SheetPreview {
  number: number
  calls: number
  drafts: number
  people: number
  sample: { name: string, intro: string, calls: string } | null
}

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

export interface CallAnswer { callId: string, roomState: 'none' | 'requested' | 'confirmed' | 'lost', warnings: CallWarning[] }
