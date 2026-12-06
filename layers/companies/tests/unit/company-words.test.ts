// How a company is described in a line on the Companies list, and the badge for an engagement's state.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useCompanyWords } from '../../app/composables/useCompanyWords'

afterEach(() => vi.unstubAllGlobals())

describe('useCompanyWords', () => {
  it('names the kinds, what is live, the primary contact and the last date, leaving out what it lacks', () => {
    stubApp(null)
    vi.stubGlobal('useDates', () => ({ day: (at: number) => `day ${at}` }))
    const words = useCompanyWords()
    expect(words.describe({ kinds: ['act', 'hire'], live: 2, primaryContact: 'Alex Morgan', lastDate: 5 }))
      .toBe('companies.kinds.act, companies.kinds.hire · companies.live {"count":2} · companies.primary-is {"name":"Alex Morgan"} · companies.last-date {"date":"day 5"}')
    expect(words.describe({ kinds: [], live: 0, primaryContact: null, lastDate: null })).toBe('companies.no-engagements')
    expect(words.stateBadge('confirmed')).toEqual({ label: 'companies.states.confirmed', tone: 'success' })
    expect(words.stateBadge('offered')).toEqual({ label: 'companies.states.offered', tone: 'info' })
  })
})
