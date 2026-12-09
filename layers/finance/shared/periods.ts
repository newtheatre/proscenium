// A period's name on a screen, from the kit's date words. The stored label stays in English for files.

/** The kit's words for dates (useDates), and how two ends are put together. */
export interface PeriodWords {
  monthYear: (date: string) => string
  monthBrief: (date: string) => string
  day: (date: string) => string
  addDays: (date: string, days: number) => string
  range: (from: string, to: string) => string
}

/** A calendar month, a run of whole months, or a span of days. */
export function periodName(startsOn: string, endsOn: string, words: PeriodWords): string {
  const wholeMonths = startsOn.endsWith('-01') && words.addDays(endsOn, 1).endsWith('-01')
  if (wholeMonths && startsOn.slice(0, 7) === endsOn.slice(0, 7)) return words.monthYear(startsOn) // not-policy: a date's year and month
  const say = wholeMonths ? words.monthBrief : words.day
  return words.range(say(startsOn), say(endsOn))
}
