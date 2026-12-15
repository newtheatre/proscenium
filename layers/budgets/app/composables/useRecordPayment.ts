// Records chosen claims paid one request each, so each claim's payment, posting and notice fit in a
// unit of their own. A retry with the same key replays those already recorded rather than paying twice.
import type { ClaimToPay } from './usePaymentsToMake'

export interface PaidHow { outside: boolean, method: string, paidOn: string, reference: string | null }

export function useRecordPayment() {
  const { $api } = useNuxtApp()
  return async function recordPaid(claims: ClaimToPay[], how: PaidHow, key: string): Promise<void> {
    const { paidOn, reference } = how
    for (const c of claims) {
      const headers = { 'idempotency-key': `${key}:${c.id}` }
      if (how.outside) await $api('/api/budgets/to-pay/paid-outside', { method: 'POST', headers, body: { claims: [c.id], paidOn, reference } })
      else await $api('/api/payments/disbursements', { method: 'POST', headers, body: { owner: 'budgets', parts: [{ record: c.id, amountMinor: c.owedMinor }], method: how.method, paidOn, reference } })
    }
  }
}
