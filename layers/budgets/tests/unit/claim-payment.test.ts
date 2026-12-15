// Record payment on a claim's page: the claim grouped as Payments to make would group it, and the action.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { payGroupOf, useClaimPayment } from '../../app/composables/useClaimPayment'
import type { ClaimView } from '../../app/composables/useClaim'

afterEach(() => vi.unstubAllGlobals())

const view = (toPay: ClaimView['toPay']) => ({
  claim: { id: 'ecl_1', number: '2026-0007', title: 'Paint', currency: 'GBP', approvedMinor: 2_400, paidMinor: 900, payRoute: 'bank-transfer', claimant: 'Jess Morgan' },
  toPay,
}) as unknown as ClaimView

describe('payGroupOf', () => {
  it('groups the claim alone, for what is still owed on it', () => {
    expect(payGroupOf(view({ owedMinor: 1_500, paymentsOn: true }))).toMatchObject({
      key: 'ecl_1', claimant: 'Jess Morgan', route: 'bank-transfer', currency: 'GBP', owedMinor: 1_500,
      claims: [{ id: 'ecl_1', number: '2026-0007', owedMinor: 1_500, approvedMinor: 2_400, paidMinor: 900 }],
    })
  })

  it('is nothing when the viewer is not offered the payment', () => {
    expect(payGroupOf(view(null))).toBeNull()
    expect(payGroupOf(null)).toBeNull()
  })
})

describe('useClaimPayment', () => {
  it('offers Pay with the amount, or Mark paid while Payments is off, and opens the dialog', () => {
    stubApp(null)
    vi.stubGlobal('useBudgetText', () => ({ money: (minor: number) => `£${(minor / 100).toFixed(2)}` }))
    const data = ref<ClaimView | null>(view({ owedMinor: 1_500, paymentsOn: true }))
    const payment = useClaimPayment(data, async () => {})
    expect(payment.action.value[0]!.label).toBe('budgets.screens.to-pay.pay-all {"amount":"£15.00"}')
    payment.action.value[0]!.onSelect()
    expect(payment.paying.value).toBe(true)
    data.value = view({ owedMinor: 1_500, paymentsOn: false })
    expect(payment.outside.value).toBe(true)
    expect(payment.action.value[0]!.label).toBe('budgets.screens.to-pay.outside-all {"amount":"£15.00"}')
    data.value = view(null)
    expect(payment.action.value).toEqual([])
  })

  it('says it is recorded and reads the claim again', async () => {
    const app = stubApp(null)
    vi.stubGlobal('useBudgetText', () => ({ money: () => '' }))
    let read = 0
    await useClaimPayment(ref(view(null)), async () => { read++ }).recorded()
    expect(app.toasts[0]).toMatchObject({ title: 'budgets.screens.to-pay.recorded', color: 'success' })
    expect(read).toBe(1)
  })
})
