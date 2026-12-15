// Record payment from an approved claim's own page (BC-30): the dialog Payments to make opens, for this
// one claim and what is still owed on it. The server offers it only to a payer, never on their own claim.
import type { Ref } from 'vue'
import type { ClaimView } from './useClaim'
import type { PayGroup } from './usePaymentsToMake'

/** The claim as Payments to make groups it, or null when the viewer is not offered its payment. */
export function payGroupOf(view: ClaimView | null | undefined): PayGroup | null {
  if (!view?.toPay) return null
  const { claim, toPay } = view
  const claimant = claim.claimant ?? ''
  const one = { id: claim.id, number: claim.number, title: claim.title, claimantId: null, claimant, payRoute: claim.payRoute, currency: claim.currency, approvedMinor: claim.approvedMinor ?? 0, paidMinor: claim.paidMinor, owedMinor: toPay.owedMinor, decidedAt: null }
  return { key: claim.id, claimant, route: claim.payRoute, currency: claim.currency, owedMinor: toPay.owedMinor, claims: [one] }
}

export function useClaimPayment(data: Ref<ClaimView | null | undefined>, refresh: () => Promise<void>) {
  const { t } = useT()
  const toast = useToast()
  const text = useBudgetText()
  const group = computed(() => payGroupOf(data.value))
  const outside = computed(() => data.value?.toPay?.paymentsOn === false)
  const paying = ref(false)
  const action = computed(() => group.value
    ? [{ label: t(outside.value ? 'budgets.screens.to-pay.outside-all' : 'budgets.screens.to-pay.pay-all', { amount: text.money(group.value.owedMinor, group.value.currency) }), icon: 'i-lucide-banknote-arrow-up', onSelect: () => { paying.value = true } }]
    : [])
  async function recorded() {
    toast.add({ title: t('budgets.screens.to-pay.recorded'), color: 'success' })
    await refresh()
  }
  return { group, outside, paying, action, recorded }
}
