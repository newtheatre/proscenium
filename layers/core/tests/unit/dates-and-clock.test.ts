// useDates' shapes and its wall-clock formatter, useClock, and the Modules screen's words, with
// Nuxt's auto-imports stood in for.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { useDates } from '../../app/composables/useDates'
import { useClock } from '../../app/composables/useClock'
import { useModuleWords } from '../../app/composables/useModuleWords'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function stubDates(timeZone: string, language = 'en-GB', weekStart?: string) {
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useT', () => ({ t: (key: string, words?: Record<string, string>) => words ? `${key} ${Object.values(words).join(' ')}` : key }))
  vi.stubGlobal('usePublicSettings', () => ({ data: ref({ 'core.locale.language': { value: language }, 'core.locale.time-zone': { value: timeZone }, ...(weekStart ? { 'core.organisation.week-start': { value: weekStart } } : {}) }) }))
}

describe('a stored local date and time', () => {
  it('reads as it was written, whatever the theatre\'s zone', () => {
    stubDates('Pacific/Auckland')
    const { dateTimeLocal } = useDates()
    expect(dateTimeLocal('2027-07-01T19:30')).toBe('Thu, 1 Jul 2027, 19:30')
    expect(dateTimeLocal('2027-07-01T19:30:00')).toBe('Thu, 1 Jul 2027, 19:30')
  })

  it('says nothing for a value that is not a local date and time', () => {
    stubDates('Europe/London')
    const { dateTimeLocal } = useDates()
    expect(dateTimeLocal('2027-07-01')).toBe('')
    expect(dateTimeLocal('2027-07-01T19:30:00Z')).toBe('')
    expect(dateTimeLocal(null)).toBe('')
  })
})

describe('useClock', () => {
  function stubLife() {
    const life: { mounted?: () => void, unmounted?: () => void } = {}
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('readonly', (r: unknown) => r)
    vi.stubGlobal('onMounted', (fn: () => void) => { life.mounted = fn })
    vi.stubGlobal('onBeforeUnmount', (fn: () => void) => { life.unmounted = fn })
    return life
  }

  it('is null on the server and until mounted, so the first draw matches the server\'s', () => {
    stubLife()
    expect(useClock().value).toBeNull()
  })

  it('ticks every so often once mounted, and stops when the screen goes', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1_000_000)
    const life = stubLife()
    const now = useClock(5000)
    life.mounted!()
    expect(now.value).toBe(1_000_000)
    vi.advanceTimersByTime(5000)
    expect(now.value).toBe(1_005_000)
    life.unmounted!()
    vi.advanceTimersByTime(5000)
    expect(now.value).toBe(1_005_000)
  })
})

describe('a list of names', () => {
  it('is joined in the theatre\'s language', () => {
    stubDates('Europe/Paris', 'fr-FR')
    vi.stubGlobal('useDates', useDates)
    vi.stubGlobal('useT', () => ({ t: (key: string) => key, te: () => false }))
    expect(useModuleWords().listOf(['Finance', 'Payments'])).toBe('Finance et Payments')
  })
})

describe('every shape useDates gives', () => {
  // 1 September 2027, 18:30 UTC: 19:30 in London, which is on summer time then.
  const at = Date.UTC(2027, 8, 1, 18, 30)

  it('shows an instant in the theatre\'s zone and a calendar date as it is', () => {
    stubDates('Europe/London')
    const d = useDates()
    expect([d.day(at), d.dayLong(at), d.dayNamed(at), d.dayBrief(at)]).toEqual(['1 Sept 2027', '1 September 2027', 'Wed, 1 Sept 2027', 'Wed 1 Sept'])
    expect([d.dateTime(at), d.brief(at), d.time(at)]).toEqual(['Wed, 1 Sept 2027, 19:30', '1 Sept, 19:30', '19:30'])
    expect([d.monthYear('2027-09-01'), d.monthBrief('2027-09-01'), d.dayAxis('2027-09-01')]).toEqual(['September 2027', 'Sept 2027', 'Wed 1'])
    expect(d.day('2027-09-01')).toBe('1 Sept 2027')
    expect(d.day(new Date(at).toISOString())).toBe('1 Sept 2027')
  })

  it('names a range and a span once when both ends fall on one day', () => {
    stubDates('Europe/London')
    const d = useDates()
    expect(d.range('2027-09-01', '2027-09-04')).toBe('core.dates.range 1 Sept 2027 4 Sept 2027')
    expect(d.range('2027-09-01', '2027-09-01')).toBe('1 Sept 2027')
    expect(d.span('2027-03-02', '2027-03-06')).toMatch(/^2\s–\s6 Mar 2027$/)
    expect(d.span('2027-03-02', '2027-03-02')).toBe('2 Mar 2027')
    expect(d.span(at, at + 86_400_000)).toMatch(/^1\s–\s2 Sept 2027$/)
  })

  it('names months and days of the year, and gives an instant back as a local date and time', () => {
    stubDates('Europe/London')
    const d = useDates()
    expect([d.monthName(8), d.dayOfYear(7, 31)]).toEqual(['August', '31 July'])
    expect(d.toLocal(at)).toBe('2027-09-01T19:30')
    expect([d.toLocal(null), d.toLocal(undefined)]).toEqual(['', ''])
    expect(d.zone.value).toBe('Europe/London')
  })

  it('says today in the theatre\'s zone, which is already tomorrow in Auckland', () => {
    vi.useFakeTimers()
    vi.setSystemTime(Date.UTC(2027, 8, 1, 18, 30))
    stubDates('Pacific/Auckland')
    expect(useDates().today()).toBe('2027-09-02')
  })

  it('counts days on from a calendar date across a month and a year, and back', () => {
    stubDates('Europe/London')
    const { addDays } = useDates()
    expect([addDays('2027-09-30', 2), addDays('2027-12-25', 14), addDays('2027-03-01', -1)]).toEqual(['2027-10-02', '2028-01-08', '2027-02-28'])
  })
})

describe('a span of time and the week', () => {
  const at = Date.UTC(2027, 8, 1, 18, 30)

  it('names a span of hours in the theatre\'s zone, once when it has no length', () => {
    stubDates('Europe/London')
    const d = useDates()
    expect(d.timeSpan(at, at + 9_000_000)).toBe('core.dates.range 19:30 22:00')
    expect(d.timeSpan(at, at)).toBe('19:30')
  })

  it('starts a week on the theatre\'s first day, Monday until one is chosen', () => {
    stubDates('Europe/London')
    expect([useDates().weekStart.value, useDates().weekOf('2027-09-01'), useDates().weekOf('2027-09-06')]).toEqual([1, '2027-08-30', '2027-09-06'])
    stubDates('Europe/London', 'en-GB', 'sunday')
    expect([useDates().weekStart.value, useDates().weekOf('2027-09-01'), useDates().weekOf('2027-09-05')]).toEqual([0, '2027-08-29', '2027-09-05'])
    stubDates('Europe/London', 'en-GB', 'saturday')
    expect([useDates().weekStart.value, useDates().weekOf('2027-09-01'), useDates().weekOf('2027-01-01')]).toEqual([6, '2027-08-28', '2026-12-26'])
  })
})

describe('the Modules screen\'s words', () => {
  const view = (id: string, over: Partial<{ on: boolean, requires: string[], requiredBy: string[], screens: { id: string, menu: string }[] }> = {}) => ({ id, on: true, requires: [], requiredBy: [], screens: [], ...over })
  const words = (known: Record<string, string>) => {
    stubDates('Europe/London')
    vi.stubGlobal('useDates', useDates)
    vi.stubGlobal('useT', () => ({ t: (key: string) => known[key] ?? key, te: (key: string) => key in known }))
    return useModuleWords()
  }

  it('names a module, its page and its screens from the catalogue, falling back to the id', () => {
    const w = words({
      'bar.module.name': 'Bar', 'bar.module.description': 'Drinks and snacks', 'core.navigation.groups.communications.label': 'Communications',
      'core.modules.page.core.name': 'Programme and people', 'core.modules.page.core.description': 'The theatre itself', 'bar.navigation.till.label': 'Till', 'core.modules.dialog.shell.live': 'Tonight',
    })
    expect([w.nameOf('bar'), w.nameOf('communications'), w.nameOf('x-unknown')]).toEqual(['Bar', 'Communications', 'x-unknown'])
    expect([w.descriptionOf('bar'), w.descriptionOf('x-unknown')]).toEqual(['Drinks and snacks', undefined])
    expect([w.pageNameOf('core'), w.pageNameOf('bar'), w.pageDescriptionOf('core'), w.pageDescriptionOf('bar')]).toEqual(['Programme and people', 'Bar', 'The theatre itself', 'Drinks and snacks'])
    expect(w.listOf(['Bar', 'Finance', 'Payments'])).toBe('Bar, Finance and Payments')
    expect(w.screensOf({ screens: [{ id: 'bar.till', menu: 'live' }, { id: 'bar.unlabelled', menu: 'console' }] } as never)).toEqual([{ id: 'bar.till', menu: 'live', label: 'Till', shell: 'Tonight' }])
  })

  it('finds what keeps a module on, what depends on it in switch-off order, and what it needs', () => {
    const w = words({})
    const all = [
      view('core', { requiredBy: ['payments', 'bar'] }),
      view('payments', { requires: ['core'], requiredBy: ['bar'] }),
      view('bar', { requires: ['payments', 'core'] }),
      view('festival', { on: false, requires: ['core'] }),
    ]
    expect(w.keptOnBy(all[0]! as never, all as never)).toEqual(['payments', 'bar'])
    expect(w.keptOnBy({ ...all[0]!, on: false } as never, all as never)).toEqual([])
    expect(w.dependantsOf(all[0]! as never, all as never)).toEqual(['bar', 'payments'])
    expect(w.needsOf(all[2]! as never, all as never)).toEqual(['payments', 'core'])
  })
})
