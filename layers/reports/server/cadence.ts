// When a schedule sends next (rules S2 and S3): the first slot after a moment, in the theatre's time
// zone, so a slot missed while the site was down is skipped rather than caught up.
import { instantOfLocal, localDateOf } from '#kit/clock'
import { SCHEDULE_CADENCES, type ScheduleCadence } from '../shared/schedules'

export const CADENCES = SCHEDULE_CADENCES
export type Cadence = ScheduleCadence

export interface Slot { cadence: Cadence, onDay: number | null, sendAt: string }
/** The theatre's calendar: its time zone, the committee year's last day (MM-DD) and each season's last day. */
export interface Calendar { timeZone: string, yearEnd: string, seasonEnds: string[] }

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10) // not-policy: the length of YYYY-MM-DD
}
const isoWeekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() || 7 // not-policy: Sunday is 7 in ISO 8601
const dayOfMonth = (date: string, offset: number, day: number) => {
  const [y, m] = date.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(y, m - 1 + offset, day)).toISOString().slice(0, 10) // not-policy: the length of YYYY-MM-DD
}

/** The dates a slot may fall on, earliest first, starting no earlier than the local date of `after`. */
function candidates(slot: Slot, today: string, cal: Calendar): string[] {
  if (slot.cadence === 'weekly') return Array.from({ length: 8 }, (_, i) => addDays(today, i)).filter(d => isoWeekday(d) === slot.onDay) // not-policy: a week and a day
  if (slot.cadence === 'monthly') return [0, 1, 2].map(o => dayOfMonth(today, o, slot.onDay ?? 1))
  if (slot.cadence === 'season-end') return [...cal.seasonEnds].sort().map(end => addDays(end, 1))
  const year = Number(today.slice(0, 4)) // not-policy: the year in YYYY-MM-DD
  return [year - 1, year, year + 1].map(y => addDays(`${y}-${cal.yearEnd}`, 1))
}

/** The instant of the first slot after `after`, or null when there is none to come (no season left). */
export function nextSlot(slot: Slot, after: number, cal: Calendar): number | null {
  const today = localDateOf(after, cal.timeZone)
  for (const date of candidates(slot, today, cal)) {
    const at = instantOfLocal(date, slot.sendAt, cal.timeZone)
    if (at > after) return at
  }
  return null
}
