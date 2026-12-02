// A period's name on a screen, in the theatre's language. The stored label stays in English for files.

const instant = (date: string) => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return Date.UTC(y, m - 1, d)
}
const DAY = 86_400_000 // not-policy: one day

/** A calendar month, a run of whole months, or a span of days; `joined` puts the two ends together. */
export function periodName(startsOn: string, endsOn: string, language: string, joined: (from: string, to: string) => string): string {
  const say = (options: Intl.DateTimeFormatOptions, date: string) => new Intl.DateTimeFormat(language, { ...options, timeZone: 'UTC' }).format(instant(date))
  const wholeMonths = startsOn.endsWith('-01') && new Date(instant(endsOn) + DAY).getUTCDate() === 1
  if (wholeMonths && startsOn.slice(0, 7) === endsOn.slice(0, 7)) return say({ month: 'long', year: 'numeric' }, startsOn)
  const shape: Intl.DateTimeFormatOptions = wholeMonths ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' }
  return joined(say(shape, startsOn), say(shape, endsOn))
}
