// Approves a waiting claim from the Approvals list without opening it: every item this person
// decides, in full, on the line the claimant chose; or the second approval. Anything less than in
// full, or over budget for a holder, is decided on the claim's own page.
import type { ClaimView } from './useClaim'

export function useApproveInFull(done: () => Promise<void>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  return async function approveInFull(claimId: string): Promise<void> {
    try {
      const view = await $api<ClaimView>(`/api/budgets/claims/${claimId}` as string)
      const yours = new Set(view.review?.yours ?? [])
      const items = view.review?.mayApproveSecond ? [] : view.items.filter(i => yours.has(i.id)).map(i => ({ id: i.id, lineId: i.lineId, categoryId: i.categoryId, approvedMinor: i.amountMinor }))
      await $api(`/api/budgets/claims/${claimId}/approve` as string, { method: 'POST', body: { version: view.claim.version, items } })
      toast.add({ title: t('budgets.screens.claims.approved'), color: 'success' })
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
    }
    await done()
  }
}
