// Recording chosen claims paid: one request per claim, each with its own key from the dialogue's.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useRecordPayment } from '../../app/composables/useRecordPayment'
import type { ClaimToPay } from '../../app/composables/usePaymentsToMake'

afterEach(() => vi.unstubAllGlobals())

const claim = (id: string, owedMinor: number) => ({ id, owedMinor }) as ClaimToPay
const claims = Array.from({ length: 8 }, (_, i) => claim(`ecl_${i}`, 100 * (i + 1)))

describe('useRecordPayment', () => {
  it('pays eight claims as eight payments, each keyed on the claim, so none is too large for one unit', async () => {
    const app = stubApp(null)
    await useRecordPayment()(claims, { outside: false, method: 'bank-transfer', paidOn: '2026-12-02', reference: 'EXP' }, 'k')
    expect(app.calls).toHaveLength(8)
    expect(app.calls[7]).toEqual({ path: '/api/payments/disbursements', options: { method: 'POST', headers: { 'idempotency-key': 'k:ecl_7' }, body: { owner: 'budgets', parts: [{ record: 'ecl_7', amountMinor: 800 }], method: 'bank-transfer', paidOn: '2026-12-02', reference: 'EXP' } } })
  })

  it('marks claims paid outside the app one at a time, and stops at a refusal', async () => {
    const app = stubApp(null, { fail: () => app.calls.length === 3 ? { reason: 'No longer owed' } : undefined })
    await expect(useRecordPayment()(claims, { outside: true, method: 'bank-transfer', paidOn: '2026-12-02', reference: null }, 'k')).rejects.toEqual({ reason: 'No longer owed' })
    expect(app.calls.map(c => (c.options?.body as { claims: string[] }).claims)).toEqual([['ecl_0'], ['ecl_1'], ['ecl_2']])
    expect(app.calls[0]!.path).toBe('/api/budgets/to-pay/paid-outside')
  })
})
