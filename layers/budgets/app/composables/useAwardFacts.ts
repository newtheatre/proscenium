// The facts both sides of a funding award show (BC-38, BC-39): who, for what, how much and how it is
// paid, the days that matter while it is offered, and what is claimed once accepted.
import type { AwardState } from './useBudgetText'

export interface AwardFactsOf {
  companyName: string | null
  productionTitle: string
  amountMinor: number
  claimedMinor: number
  currency: string
  paidAs: 'receipts' | 'lump-sum'
  claimBy: string | null
  respondBy: string | null
  state: AwardState
}

export function useAwardFacts() {
  const { t } = useT()
  const { day } = useDates()
  const text = useBudgetText()
  return (a: AwardFactsOf, line?: { label: string, value: string, to: string }) => [
    { label: t('budgets.screens.awards.company'), value: a.companyName ?? t('budgets.screens.awards.unknown-company') },
    { label: t('budgets.screens.awards.production'), value: a.productionTitle },
    { label: t('budgets.screens.awards.amount'), value: text.money(a.amountMinor, a.currency) },
    ...(['accepted', 'closed'].includes(a.state) ? [{ label: t('budgets.screens.awards.claimed'), value: text.money(a.claimedMinor, a.currency) }] : []),
    ...(line ? [line] : []),
    { label: t('budgets.screens.awards.paid-as'), value: t(`budgets.screens.awards.paid-as-options.${a.paidAs}`) },
    { label: t('budgets.screens.awards.claim-by'), value: a.claimBy ? day(a.claimBy) : t('budgets.screens.awards.no-claim-by') },
    ...(a.respondBy && a.state === 'offered' ? [{ label: t('budgets.screens.awards.respond-by'), value: day(a.respondBy) }] : []),
  ]
}
