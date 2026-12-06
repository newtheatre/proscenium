// A booking's day and wall-clock times as the time boxes hold them, and as instants in the theatre's zone.
import { parseDate, parseDateTime, parseTime, toZoned } from '@internationalized/date'

/** The instants from `start` to `end` on `day`; an end at or before the start is past midnight, on the next day. */
export function spanOf(day: string, start: string, end: string, zone: string): { startsAt: number, endsAt: number } | null {
  if (!day || !start || !end) return null
  try {
    const startsAt = toZoned(parseDateTime(`${day}T${start}`), zone).toDate().getTime()
    const endDay = end <= start ? parseDate(day).add({ days: 1 }).toString() : day
    return { startsAt, endsAt: toZoned(parseDateTime(`${endDay}T${end}`), zone).toDate().getTime() }
  }
  catch { return null }
}

/** "19:30" as a time box's value; nothing for an empty or unreadable time. */
export function timeOf(value: string) {
  try { return value ? parseTime(value) : undefined }
  catch { return undefined }
}

/** A time box's value as "19:30". */
export const clockOf = (value: unknown) => value ? String(value).slice(0, 5) : '' // not-policy: HH:MM
