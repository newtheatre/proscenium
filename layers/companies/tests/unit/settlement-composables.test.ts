// The settlement screen's steps and words, with Nuxt's auto-imports stood in for.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import type { AllocationRow, CallRow, GuestPlaces, GuestRow, PersonRow, Schedule, SettlementLineRow, SettlementPage, SettlementVersion } from '../../shared/views'
import { useEngagementSchedule } from '../../app/composables/useEngagementSchedule'
import { useGuestPlaces } from '../../app/composables/useGuestPlaces'
import { useSettlement } from '../../app/composables/useSettlement'
import { useSettlementWords } from '../../app/composables/useSettlementWords'

afterEach(() => vi.unstubAllGlobals())

const version = (id: string, state: SettlementVersion['state'], balanceMinor = 1200) => ({ id, state, balanceMinor, currency: 'GBP', lines: [], payments: [] }) as unknown as SettlementVersion
const line = (over: Partial<SettlementLineRow>): SettlementLineRow => ({ id: 'l', kind: 'gross', label: 'Gross', amountMinor: 0, rateBp: null, ofMinor: null, ...over })

describe('useSettlement', () => {
  it('finds the live version and sends each step with the balance it was shown', async () => {
    const page = { versions: [version('v1', 'superseded'), version('v2', 'proposed')] } as unknown as SettlementPage
    const app = stubApp(page, { fail: path => path.includes('/approve') ? { reason: 'Changed', status: 409 } : undefined })
    const s = await useSettlement(() => 'eng_1')
    expect(s.current.value?.id).toBe('v2')
    const v = s.current.value!
    expect(await s.propose(v)).toBe(true)
    expect(await s.agree(v)).toBe(true)
    expect(await s.query(v, 'Why?')).toBe(true)
    expect(app.calls.map(c => [c.path, c.options?.body])).toEqual([
      ['/api/companies/engagements/eng_1/settlements/v2/propose', {}],
      ['/api/companies/engagements/eng_1/settlements/v2/answer', { answer: 'agreed', balanceMinor: 1200 }],
      ['/api/companies/engagements/eng_1/settlements/v2/answer', { answer: 'queried', note: 'Why?', balanceMinor: 1200 }],
    ])
    expect(await s.approve(v)).toBe(false)
    expect(s.refusal.value?.reason).toBe('Changed')
    expect(app.toasts).toHaveLength(3)
    expect(app.refreshes.count).toBe(3)
  })

  it('has no current version when every one is closed', async () => {
    stubApp({ versions: [version('v1', 'void')] } as unknown as SettlementPage)
    expect((await useSettlement(() => 'eng_1')).current.value).toBeNull()
  })
})

describe('useSettlementWords', () => {
  it('names each line, its rounding, the balance and the state', () => {
    stubApp(null)
    const w = useSettlementWords()
    expect(w.lineLabel(line({ kind: 'company-share', rateBp: 7000 }))).toBe('companies.settlements.lines.share {"percent":70}')
    expect(w.lineLabel(line({ kind: 'company-share' }))).toBe('companies.settlements.lines.guarantee')
    expect(w.lineLabel(line({ kind: 'charge', label: 'Get-in' }))).toBe('Get-in')
    expect(w.lineLabel(line({ kind: 'gross' }))).toBe('companies.settlements.lines.gross')
    expect(w.rounding(line({}), 'GBP')).toBeNull()
    expect(w.rounding(line({ rateBp: 3333, ofMinor: 1000, amountMinor: 333 }), 'GBP')).toContain('companies.settlements.rounded')
    expect(w.rounding(line({ rateBp: 5000, ofMinor: 1000, amountMinor: 500 }), 'GBP')).toBe('companies.settlements.of {"of":"GBP 10.00"}')
    expect(w.balanceWords(version('v', 'draft', 0))).toBe('companies.settlements.balance-none')
    expect(w.balanceWords(version('v', 'draft', 500))).toContain('balance-to-company')
    expect(w.balanceWords(version('v', 'draft', -500))).toBe('companies.settlements.balance-by-company {"amount":"GBP 5.00"}')
    expect(w.stateBadge(version('v', 'queried'))).toEqual({ label: 'companies.settlements.states.queried', tone: 'warning' })
  })
})

describe('the schedule and guest places', () => {
  it('removes a call or a person only once confirmed, and keeps a refusal to show', async () => {
    let yes = false
    vi.stubGlobal('useConfirm', () => ({ confirm: async () => yes }))
    const app = stubApp({} as Schedule, { fail: path => path.includes('/people/') ? { reason: 'Called' } : undefined })
    const s = await useEngagementSchedule(() => 'eng_1')
    await s.removeCall({ id: 'c1' } as CallRow, 'Get-in')
    expect(app.calls).toHaveLength(0)
    yes = true
    await s.removeCall({ id: 'c1' } as CallRow, 'Get-in')
    await s.removePerson({ id: 'p1', name: 'Ada' } as PersonRow)
    expect(app.calls.map(c => c.path)).toEqual(['/api/companies/engagements/eng_1/calls/c1', '/api/companies/engagements/eng_1/people/p1'])
    expect(app.toasts).toHaveLength(1)
    expect(s.refusal.value?.reason).toBe('Called')
  })

  it('opens places by who is looking, and withdraws a guest once confirmed', async () => {
    let yes = false
    vi.stubGlobal('useConfirm', () => ({ confirm: async () => yes }))
    const app = stubApp({ canManage: false } as GuestPlaces, { fail: path => path.includes('/g2/') ? { reason: 'Late' } : undefined })
    const g = await useGuestPlaces(() => 'eng_1')
    expect(g.open({ state: 'open', namesDueAt: Date.now() + 60_000 } as AllocationRow)).toBe(true)
    expect(g.open({ state: 'open', namesDueAt: 0 } as AllocationRow)).toBe(false)
    app.data.value = { canManage: true } as GuestPlaces
    expect(g.open({ state: 'named', namesDueAt: 0 } as AllocationRow)).toBe(true)
    expect(g.open({ state: 'released', namesDueAt: 0 } as AllocationRow)).toBe(false)
    await g.withdraw({ id: 'g1', name: 'Ada' } as GuestRow)
    expect(app.calls).toHaveLength(0)
    yes = true
    await g.withdraw({ id: 'g1', name: 'Ada' } as GuestRow)
    await g.withdraw({ id: 'g2', name: 'Bo' } as GuestRow)
    expect(app.toasts).toHaveLength(1)
    expect(g.refusal.value?.reason).toBe('Late')
  })
})
