// The loans list's tabs (S4), kept in the address, with Nuxt's router stood in for.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref, watch } from 'vue'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useLoanList } from '../../app/composables/useLoanList'
import type { LoanRow } from '../../shared/loans'

afterEach(() => vi.unstubAllGlobals())

const loan = (id: string, state: string, more: Partial<LoanRow> = {}) => ({ id, state, borrower: id, department: 'Lighting', dueBackAt: Date.now() + 86_400_000, overdue: false, ...more }) as LoanRow
// Overdue is the server's word (`overdue`), not worked out from `dueBackAt` against the browser's clock.
const loans = [loan('a', 'approved'), loan('b', 'out', { dueBackAt: 1 }), loan('c', 'out', { overdue: true }), loan('d', 'returned')]

function setUp(query: Record<string, string> = {}) {
  stubApp(null)
  const route = reactive({ query: { ...query } as Record<string, string | undefined> })
  vi.stubGlobal('watch', watch)
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => ({ replace: ({ query }: { query: Record<string, string | undefined> }) => { route.query = query } }))
  return { route, l: useLoanList(ref(loans)) }
}

describe('useLoanList', () => {
  it('opens the first tab with anything in it, and keeps a chosen tab in the address', () => {
    const { route, l } = setUp()
    expect(l.tab.value).toBe('approved')
    l.tab.value = 'out'
    expect(route.query.tab).toBe('out')
    expect(l.shown.value.map(x => x.id)).toEqual(['b'])
  })

  it('opens the tab the address names, counts overdue apart and keeps finished loans below', () => {
    const { l } = setUp({ tab: 'overdue' })
    expect(l.tab.value).toBe('overdue')
    expect(l.shown.value.map(x => x.id)).toEqual(['c'])
    expect(l.counts.value).toMatchObject({ requested: 0, approved: 1, out: 1, overdue: 1 })
    expect(l.finished.value.map(x => x.id)).toEqual(['d'])
    l.q.value = 'zzz'
    expect(l.shown.value).toEqual([])
  })
})
