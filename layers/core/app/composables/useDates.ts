// Dates and times as text, the same on every screen: in the theatre's language
// (core.locale.language) and, for an instant, in the theatre's time zone (core.locale.time-zone),
// whatever the viewer's. A value is an instant in milliseconds or a calendar date ("2027-09-01"),
// which has no time zone and is never shifted by one.
import { fromAbsolute, getLocalTimeZone, parseDate, toCalendarDateTime } from '@internationalized/date'

export type DateInput = number | string | Date

const SHAPES = {
  /** 1 Sept 2027 */
  day: { day: 'numeric', month: 'short', year: 'numeric' },
  /** 1 September 2027 */
  dayLong: { day: 'numeric', month: 'long', year: 'numeric' },
  /** Wed 1 Sept 2027 */
  dayNamed: { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' },
  /** Wed 1 Sept: a date that is plainly this year or next, as on a button. */
  dayBrief: { weekday: 'short', day: 'numeric', month: 'short' },
  /** Wed 1 Sept 2027, 19:30 */
  dateTime: { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' },
  /** 1 Sept, 19:30: for a chart's axis and other tight places, where the year is plain from what is around it. */
  brief: { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
  /** Wed 1: a day on a chart's axis, where the month is plain from what is around it. */
  dayAxis: { weekday: 'short', day: 'numeric' },
  /** Sept 2027: a month on a chart's axis. */
  monthBrief: { month: 'short', year: 'numeric' },
  /** September 2027: since when, where the day does not matter. */
  monthYear: { month: 'long', year: 'numeric' },
  /** 19:30 */
  time: { hour: '2-digit', minute: '2-digit' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>
type Shape = keyof typeof SHAPES

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/ // not-policy: a date's shape
const WEEK_STARTS = { sunday: 0, monday: 1, saturday: 6 } as const // not-policy: days counted from Sunday, as JavaScript does
const LOCAL_DATE_TIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(:\d{2})?$/ // not-policy: a local date and time's shape

export function useDates() {
  const { t } = useT()
  const { data: settings } = usePublicSettings()
  const language = computed(() => (settings.value?.['core.locale.language']?.value as string | undefined) || 'en-GB')
  /** The theatre's zone; undefined until one is set, when the device's own is used. */
  const timeZone = computed(() => (settings.value?.['core.locale.time-zone']?.value as string | undefined) || undefined)

  const formats = computed(() => {
    const make = (zone: string | undefined) => Object.fromEntries(
      (Object.keys(SHAPES) as Shape[]).map(shape => [shape, new Intl.DateTimeFormat(language.value, { ...SHAPES[shape], timeZone: zone })]),
    ) as Record<Shape, Intl.DateTimeFormat>
    return { instant: make(timeZone.value), calendar: make('UTC') }
  })
  function format(shape: Shape, value: DateInput): string {
    if (typeof value === 'string' && CALENDAR_DATE.test(value)) return formats.value.calendar[shape].format(new Date(`${value}T00:00:00Z`))
    return formats.value.instant[shape].format(typeof value === 'string' ? new Date(value) : value)
  }

  const day = (value: DateInput) => format('day', value)
  const dayLong = (value: DateInput) => format('dayLong', value)
  const dayNamed = (value: DateInput) => format('dayNamed', value)
  const dayBrief = (value: DateInput) => format('dayBrief', value)
  const dateTime = (value: number | Date) => format('dateTime', value)
  const brief = (value: number | Date) => format('brief', value)
  const monthYear = (value: DateInput) => format('monthYear', value)
  const dayAxis = (value: DateInput) => format('dayAxis', value)
  const monthBrief = (value: DateInput) => format('monthBrief', value)
  const time = (value: number | Date) => format('time', value)
  /** A stored local date and time with no zone ("2027-07-01T19:30") as it was written: Thu, 1 Jul 2027, 19:30. */
  function dateTimeLocal(value: string | null | undefined): string {
    const found = value ? LOCAL_DATE_TIME.exec(value) : null
    return found ? formats.value.calendar.dateTime.format(new Date(`${found[1]}T${found[2]}:00Z`)) : ''
  }
  /** "1 Sept 2027 to 4 Sept 2027", or one day when both ends fall on the same one; times on one day name it once. */
  function range(from: DateInput, to: DateInput, shape: 'day' | 'dayLong' | 'dayNamed' | 'dateTime' = 'day'): string {
    const [first, last] = [format(shape, from), format(shape, to)]
    if (first === last) return first
    const oneDay = shape === 'dateTime' && typeof to !== 'string' && format('day', from) === format('day', to)
    return t('core.dates.range', { from: first, to: oneDay ? format('time', to) : last })
  }

  /** "2–6 Mar 2027": a span of days as short as the language writes it, sharing the month and year where it can. */
  function span(from: DateInput, to: DateInput): string {
    const calendar = typeof from === 'string' && CALENDAR_DATE.test(from)
    const at = (v: DateInput) => typeof v === 'string' ? new Date(CALENDAR_DATE.test(v) ? `${v}T00:00:00Z` : v) : v
    const [first, last] = [format('day', from), format('day', to)]
    return first === last ? first : formats.value[calendar ? 'calendar' : 'instant'].day.formatRange(at(from), at(to))
  }

  /** "19:30 to 22:00": the hours of one sitting, in the theatre's zone; one time when it has no length. */
  function timeSpan(from: number | Date, to: number | Date): string {
    const [first, last] = [time(from), time(to)]
    return first === last ? first : t('core.dates.range', { from: first, to: last })
  }

  /** The theatre's first day of the week (core.organisation.week-start), counted from Sunday as 0. */
  const weekStart = computed<number>(() => WEEK_STARTS[settings.value?.['core.organisation.week-start']?.value as keyof typeof WEEK_STARTS] ?? 1)
  /** The first day of the week that holds a calendar date ("2027-09-01" gives "2027-08-30" for a Monday start). */
  function weekOf(date: string): string {
    const at = new Date(`${date}T12:00:00Z`) // not-policy: midday, clear of any zone's edge
    at.setUTCDate(at.getUTCDate() - (at.getUTCDay() - weekStart.value + 7) % 7) // not-policy: days in a week
    return at.toISOString().slice(0, 10) // not-policy: the length of a date
  }

  /** A month's name from its number, 1 to 12: "August". */
  const monthName = (month: number) => new Intl.DateTimeFormat(language.value, { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2001, month - 1, 1)) // not-policy: any year, to name a month

  /** A day of any year from its month and day: "31 July", as a year end or a year's start reads. */
  const dayOfYear = (month: number, dayOfMonth: number) => new Intl.DateTimeFormat(language.value, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.UTC(2001, month - 1, dayOfMonth)) // not-policy: a year that is not a leap year

  /** The zone the date-time fields work in. */
  const zone = computed(() => timeZone.value ?? getLocalTimeZone())
  /** An instant as a local date and time in the theatre's zone ("2027-09-01T19:30"), as some routes take it. */
  function toLocal(ms: number | null | undefined): string {
    if (ms === null || ms === undefined) return ''
    return toCalendarDateTime(fromAbsolute(ms, zone.value)).toString().slice(0, 16) // not-policy: the length of a date and time to the minute
  }
  /** Today in the theatre's zone ("2027-09-01"), as the day a calendar date is compared with. */
  const today = () => toLocal(Date.now()).slice(0, 10) // not-policy: the length of a date
  /** A calendar date some days on (or back, when negative): ("2027-09-30", 2) gives "2027-10-02". */
  const addDays = (date: string, days: number) => parseDate(date).add({ days }).toString()

  return { language, timeZone, zone, monthName, dayOfYear, day, dayLong, dayNamed, dayBrief, dateTime, brief, monthYear, dayAxis, monthBrief, time, dateTimeLocal, range, span, timeSpan, weekStart, weekOf, toLocal, today, addDays }
}
