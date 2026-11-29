// The call editor's form (screen P2) as pure functions: filled from a call or from the schedule's usual
// call, turned into instants in the theatre's zone, and into a body that sends the lineup only when it changed.
import { parseDate, parseDateTime, toZoned } from '@internationalized/date'
import type { SeenCall } from '../../server/schedule-view'
import type { Schedule } from '../../server/schedules'

/** A person's own times on the call as clock times, empty for the call's own. */
export interface OwnTimes { from: string, until: string }
export interface CallForm { kindTermId: string, title: string, day: string, from: string, until: string, where: 'room' | 'place', bookableId: string, place: string, units: string[], people: string[], times: Record<string, OwnTimes>, notes: string, privateNotes: string }

const HOUR_MINUTES = 60 // not-policy: minutes in an hour
const DAY_MINUTES = 24 * HOUR_MINUTES // not-policy: minutes in a day
const USUAL_MINUTES = 3 * HOUR_MINUTES // not-policy: a usual call's length when the schedule names none

export const blankCallForm = (): CallForm => ({ kindTermId: '', title: '', day: '', from: '', until: '', where: 'place', bookableId: '', place: '', units: [], people: [], times: {}, notes: '', privateNotes: '' })

/** A clock time some minutes later, round the clock past midnight. */
function clockLater(clock: string, minutes: number): string {
  const total = (Number(clock.slice(0, 2)) * HOUR_MINUTES + Number(clock.slice(3, 5)) + minutes) % DAY_MINUTES
  return `${String(Math.floor(total / HOUR_MINUTES)).padStart(2, '0')}:${String(total % HOUR_MINUTES).padStart(2, '0')}`
}

const added = (c: SeenCall) => c.people.filter(p => p.source === 'added').map(p => p.accountId)

/** The form for a call already made; `local` gives an instant as "2027-09-01T19:30" in the theatre's zone. */
export function callFormOf(c: SeenCall, local: (ms: number) => string): CallForm {
  return {
    kindTermId: c.kindTermId, title: c.title ?? '', day: local(c.startsAt).slice(0, 10), from: local(c.startsAt).slice(11), until: local(c.endsAt).slice(11), // not-policy: date and time parts
    where: c.bookableId ? 'room' : 'place', bookableId: c.bookableId ?? '', place: c.place ?? '', units: c.units.map(u => u.unitId),
    people: added(c), times: Object.fromEntries(c.people.map(p => [p.accountId, { from: p.fromAt ? local(p.fromAt).slice(11) : '', until: p.untilAt ? local(p.untilAt).slice(11) : '' }])), // not-policy: the time part
    notes: c.notes ?? '', privateNotes: c.privateNotes ?? '',
  }
}

/** A new call on a day, from the schedule's usual start, length and place. */
export function newCallForm(s: Schedule | null, kindTermId: string, day: string): CallForm {
  const from = s?.defaultStart ?? '19:00'
  return {
    ...blankCallForm(), kindTermId, day, from, until: clockLater(from, s?.defaultLengthMinutes ?? USUAL_MINUTES),
    where: s?.defaultBookableId ? 'room' : 'place', bookableId: s?.defaultBookableId ?? '', place: s?.defaultPlace ?? '',
  }
}

/** The instants the form describes; an end at or before the start is past midnight. */
export function callSpanOf(form: CallForm, zone: string): { startsAt: number, endsAt: number } | null {
  if (!form.day || !form.from || !form.until) return null
  try {
    const startsAt = toZoned(parseDateTime(`${form.day}T${form.from}`), zone).toDate().getTime()
    const endDay = form.until <= form.from ? parseDate(form.day).add({ days: 1 }).toString() : form.day
    return { startsAt, endsAt: toZoned(parseDateTime(`${endDay}T${form.until}`), zone).toDate().getTime() }
  }
  catch { return null }
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/** A clock time on the call as an instant: before the call's start, it is past midnight. */
function ownAt(form: CallForm, clock: string, zone: string): number | null {
  if (!clock || !form.day || !form.from) return null
  const day = clock < form.from ? parseDate(form.day).add({ days: 1 }).toString() : form.day
  try { return toZoned(parseDateTime(`${day}T${clock}`), zone).toDate().getTime() }
  catch { return null }
}

const ownOf = (form: CallForm, accountId: string, zone: string) => ({ fromAt: ownAt(form, form.times[accountId]?.from ?? '', zone), untilAt: ownAt(form, form.times[accountId]?.until ?? '', zone) })

/** The lineup, sent only when it or someone's own times changed; a unit's people send times only. */
function lineupOf(form: CallForm, c: SeenCall | null, zone: string, confirmRemoval: boolean) {
  const viaUnits = (c?.people ?? []).filter(p => p.source === 'unit' && !form.people.includes(p.accountId))
  const retimed = (c?.people ?? []).some((p) => {
    const own = ownOf(form, p.accountId, zone)
    return own.fromAt !== p.fromAt || own.untilAt !== p.untilAt
  })
  if (c && !retimed && same(form.units, c.units.map(u => u.unitId)) && same(form.people, added(c))) return {}
  const people = [
    ...form.people.map(accountId => ({ accountId, ...ownOf(form, accountId, zone) })),
    ...viaUnits.map(p => ({ accountId: p.accountId, ...ownOf(form, p.accountId, zone), timesOnly: true })),
  ]
  const units = form.units.map(unitId => ({ unitId, atLocal: c?.units.find(u => u.unitId === unitId)?.atLocal ?? null }))
  return { units, people, ...(confirmRemoval ? { confirmRemoval } : {}) }
}

/** What the make and change routes take. */
export function callBodyOf(form: CallForm, c: SeenCall | null, zone: string, confirmRemoval: boolean) {
  return {
    kindTermId: form.kindTermId, title: form.title.trim() || null, ...callSpanOf(form, zone),
    bookableId: form.where === 'room' ? form.bookableId || null : null, place: form.where === 'place' ? form.place.trim() || null : null,
    notes: form.notes.trim() || null, privateNotes: form.privateNotes.trim() || null, ...lineupOf(form, c, zone, confirmRemoval),
  }
}
