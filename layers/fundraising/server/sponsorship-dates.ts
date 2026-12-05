// A renewal's term: it starts the day after the last one ends and lasts as long, in whole months where
// the last one did, so a year from 1 September stays a year through a leap day.
import { addDays, addMonths } from '#kit/clock'

const DAY = 86_400_000 // not-policy: a day in milliseconds, to count the days between two dates

export function nextTerm(startsOn: string, endsOn: string): { startsOn: string, endsOn: string } {
  const next = addDays(endsOn, 1)
  const months = (Number(next.slice(0, 4)) - Number(startsOn.slice(0, 4))) * 12 + Number(next.slice(5, 7)) - Number(startsOn.slice(5, 7)) // not-policy: an ISO date's parts
  if (months > 0 && addMonths(startsOn, months) === next) return { startsOn: next, endsOn: addDays(addMonths(next, months), -1) }
  return { startsOn: next, endsOn: addDays(next, Math.round((Date.parse(endsOn) - Date.parse(startsOn)) / DAY)) }
}
