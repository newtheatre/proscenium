// Approving, declining and withdrawing a request to spend, from Approvals, Expenses or its own page.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useBudgetsRequestDecision } from '../../app/composables/useBudgetsRequestDecision'

afterEach(() => vi.unstubAllGlobals())

const request = { id: 'bgr_1', description: 'Black paint', currency: 'GBP', overMinor: 0 }
function setUp(answer: Parameters<typeof stubApp>[1] = {}, sure = true) {
  const app = stubApp(null, answer)
  vi.stubGlobal('useBudgetText', () => ({ money: (minor: number) => `£${(minor / 100).toFixed(2)}` }))
  vi.stubGlobal('useConfirm', () => ({ confirm: async () => sure }))
  return app
}

describe('useBudgetsRequestDecision', () => {
  it('names Approve by how far over budget it would go', () => {
    setUp()
    const { approveLabel } = useBudgetsRequestDecision(async () => {})
    expect(approveLabel(request)).toBe('budgets.screens.approvals.approve')
    expect(approveLabel({ ...request, overMinor: 2_500 })).toBe('budgets.screens.approvals.approve-over {"amount":"£25.00"}')
  })

  it('approves, says so and moves on', async () => {
    const app = setUp()
    let done = 0
    expect(await useBudgetsRequestDecision(async () => { done++ }).approve(request)).toBe(true)
    expect(app.calls[0]).toMatchObject({ path: '/api/budgets/requests/bgr_1/approve', options: { method: 'POST' } })
    expect(app.toasts[0]).toMatchObject({ title: 'budgets.screens.approvals.approved', color: 'success' })
    expect(done).toBe(1)
  })

  it('hands a refusal to the page that has a place for it, or toasts it', async () => {
    const fail = () => ({ reason: 'Someone has just decided this request.' })
    const app = setUp({ fail })
    const shown: unknown[] = []
    expect(await useBudgetsRequestDecision(async () => {}, r => shown.push(r)).approve(request)).toBe(false)
    expect(shown).toEqual([{ reason: 'Someone has just decided this request.' }])
    expect(app.toasts).toEqual([])
    await useBudgetsRequestDecision(async () => {}).approve(request)
    expect(app.toasts[0]).toMatchObject({ title: 'Someone has just decided this request.', color: 'error' })
  })

  it('declines with the note trimmed, and returns a refusal for the dialog', async () => {
    const app = setUp()
    expect(await useBudgetsRequestDecision(async () => {}).decline(request, '  Use the store  ')).toBeNull()
    expect(app.calls[0]!.options!.body).toEqual({ note: 'Use the store' })
    const refused = setUp({ fail: () => ({ reason: 'Say why.' }) })
    expect(await useBudgetsRequestDecision(async () => {}).decline(request, '')).toEqual({ reason: 'Say why.' })
    expect(refused.toasts).toEqual([])
  })

  it('withdraws only once confirmed', async () => {
    const app = setUp({}, false)
    expect(await useBudgetsRequestDecision(async () => {}).withdraw(request)).toBe(false)
    expect(app.calls).toEqual([])
    const sure = setUp()
    expect(await useBudgetsRequestDecision(async () => {}).withdraw(request)).toBe(true)
    expect(sure.calls[0]!.path).toBe('/api/budgets/requests/bgr_1/withdraw')
    expect(sure.toasts[0]!.title).toBe('budgets.screens.requests.withdrawn')
  })
})
