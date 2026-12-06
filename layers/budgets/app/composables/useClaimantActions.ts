// What the claimant does to their own claim on its page: remove an item, choose how they are paid, rename,
// withdraw, and submit. Removing and withdrawing ask first; a refusal is said, never swallowed. A
// submit the server refuses for an item marks that item, so the claimant sees which one to finish.
import type { Ref } from 'vue'
import type { ClaimItem, ClaimView, PayRoute } from './useClaim'

export function useClaimantActions(id: Ref<string>, data: Ref<ClaimView | null | undefined>, refresh: () => Promise<void>, act: (path: string, body: Record<string, unknown>, done: string) => Promise<boolean>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { confirm } = useConfirm()
  const toast = useToast()
  const problems = ref<Record<string, string>>({})

  function complain(e: unknown) {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
  }
  async function removeItem(item: ClaimItem) {
    const sure = await confirm({ verb: t('budgets.screens.claims.item-remove'), thing: item.description, consequence: t('budgets.screens.claims.item-remove-consequence'), button: t('budgets.screens.claims.item-remove') })
    if (!sure) return
    await $api(`/api/budgets/claims/${id.value}/items/${item.id}` as string, { method: 'DELETE', body: {} }).catch(complain)
    await refresh()
  }
  async function setRoute(payRoute: PayRoute) {
    const claim = data.value!.claim
    await $api(`/api/budgets/claims/${id.value}` as string, { method: 'PATCH', body: { title: claim.title, requestId: claim.requestId, payRoute } }).catch(complain)
    await refresh()
  }
  // Renaming refuses into the dialog that asked, so the claimant sees why beside the name.
  async function rename(title: string) {
    const claim = data.value!.claim
    await $api(`/api/budgets/claims/${id.value}` as string, { method: 'PATCH', body: { title, requestId: claim.requestId, payRoute: claim.payRoute } })
    await refresh()
  }
  async function withdraw() {
    const sure = await confirm({ verb: t('budgets.screens.claims.withdraw'), thing: data.value!.claim.title, consequence: t('budgets.screens.claims.withdraw-consequence'), button: t('budgets.screens.claims.withdraw') })
    if (sure) await act('/withdraw', {}, 'budgets.screens.claims.withdrawn')
  }
  async function submit() {
    problems.value = {}
    try {
      await $api(`/api/budgets/claims/${id.value}/submit` as string, { method: 'POST', body: { declared: true } })
      toast.add({ title: t('budgets.screens.claims.submitted'), color: 'success' })
    }
    catch (e) {
      const refusal = toRefusal(e)
      const marked: Record<string, string> = {}
      for (const [field, code] of Object.entries(refusal.fields ?? {})) {
        const [, itemId] = field.split('.')
        if (field.startsWith('items.') && itemId) marked[itemId] = t(code === 'budgets.claim.no-receipt' ? 'budgets.screens.claims.needs-receipt' : 'budgets.screens.claims.needs-line')
      }
      problems.value = marked
      toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
    }
    finally {
      await refresh()
    }
  }
  return { problems, removeItem, setRoute, rename, withdraw, submit }
}
