// How a company, an agreement's terms and a contact's to-do are put in words (part 5).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import type { AgreementVersion } from '../../shared/views'
import { useAgreementWords } from '../../app/composables/useAgreementWords'
import { useCompanyWords } from '../../app/composables/useCompanyWords'
import { useToDoWords } from '../../app/composables/useToDoWords'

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

const terms = (over: Partial<AgreementVersion>) => ({ dealType: 'none', companyShareBp: null, shareBasis: null, guaranteeMinor: null, hireFeeMinor: null, hireFeeBasis: null, depositMinor: 0, guestPlaces: 0, state: 'sent', ...over }) as AgreementVersion

describe('useAgreementWords', () => {
  it('words each deal type, the extras and the state', () => {
    stubApp(null)
    const words = useAgreementWords()
    expect(words.deal(terms({ dealType: 'split', companyShareBp: 7000, shareBasis: 'net-of-fees' }), 'GBP'))
      .toBe('companies.agreements.words.share {"percent":70,"basis":"companies.agreements.basis.net-of-fees"}')
    expect(words.deal(terms({ dealType: 'guarantee', guaranteeMinor: 60_000 }), 'GBP')).toBe('companies.agreements.words.guarantee {"amount":"GBP 600.00"}')
    expect(words.deal(terms({ dealType: 'hire', hireFeeMinor: 25_000 }), 'GBP')).toBe('companies.agreements.words.hire.flat {"amount":"GBP 250.00"}')
    expect(words.deal(terms({ dealType: 'hire' }), 'GBP')).toBe('')
    expect(words.deal(terms({}), 'GBP')).toBe('companies.agreements.words.none')
    expect(words.extras(terms({ guestPlaces: 2, depositMinor: 5000 }), 'GBP'))
      .toBe('companies.agreements.words.guests {"count":2} · companies.agreements.words.deposit {"amount":"GBP 50.00"}')
    expect(words.stateBadge(terms({ state: 'declined' }))).toEqual({ label: 'companies.agreements.states.declined', tone: 'danger' })
  })
})

describe('useToDoWords', () => {
  it('gives guest names their count and deadline, and everything else its own words', () => {
    stubApp(null)
    vi.stubGlobal('useDates', () => ({ dateTime: (at: number) => `at ${at}` }))
    const word = useToDoWords()
    expect(word({ kind: 'name-guests', count: 6, due: 9 })).toBe('companies.mine.name-guests {"count":6,"when":"at 9"}')
    expect(word({ kind: 'answer-agreement', count: 1, due: null })).toBe('companies.mine.answer-agreement')
  })
})
