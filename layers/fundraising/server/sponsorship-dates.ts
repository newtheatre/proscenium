// A renewal's term: it starts the day after the last one ends and lasts as long, in whole months where
// the last one did, so a year from 1 September stays a year through a leap day.
const DAY = 86_400_000 // not-policy: a day in milliseconds
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10) // not-policy: an ISO date's length
const addMonths = (iso: string, months: number) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + months)
  return d.toISOString().slice(0, 10) // not-policy: an ISO date's length
}

export function nextTerm(startsOn: string, endsOn: string): { startsOn: string, endsOn: string } {
  const next = shift(endsOn, 1)
  const months = (Number(next.slice(0, 4)) - Number(startsOn.slice(0, 4))) * 12 + Number(next.slice(5, 7)) - Number(startsOn.slice(5, 7)) // not-policy: an ISO date's parts
  if (months > 0 && addMonths(startsOn, months) === next) return { startsOn: next, endsOn: shift(addMonths(next, months), -1) }
  return { startsOn: next, endsOn: shift(next, Math.round((Date.parse(endsOn) - Date.parse(startsOn)) / DAY)) }
}
