// useDates' wall-clock formatter, useClock and a list of names in the theatre's language, with Nuxt's
// auto-imports stood in for.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { useDates } from '../../app/composables/useDates'
import { useClock } from '../../app/composables/useClock'
import { useModuleWords } from '../../app/composables/useModuleWords'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function stubDates(timeZone: string, language = 'en-GB') {
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useT', () => ({ t: (key: string) => key }))
  vi.stubGlobal('usePublicSettings', () => ({ data: ref({ 'core.locale.language': { value: language }, 'core.locale.time-zone': { value: timeZone } }) }))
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
