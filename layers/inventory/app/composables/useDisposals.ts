// Disposals (S9, INV-38, INV-39) in words, and the three things people do with one: propose it from
// the item, approve or decline it as a second person (D2), and mark it done once it has gone (D3).
import type { ItemDisposal } from '../../shared/disposals'
import type { ItemDetail } from '../../shared/items'
import { DISPOSAL_METHODS, type DisposalMethod } from '../../shared/states'

export interface DisposalDraft { quantity: number, method: DisposalMethod, recipient: string, policeReference: string }

export const TAKES_RECIPIENT: readonly DisposalMethod[] = ['sold', 'donated', 'recycled', 'returned-to-owner']

export function useDisposals(changed: () => Promise<unknown>) {
  const { t } = useT()
  const { money } = useMoneyText()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const busy = ref(false)

  const methodItems = (item: Pick<ItemDetail, 'ownership'>) => DISPOSAL_METHODS
    .filter(m => m !== 'returned-to-owner' || item.ownership !== 'owned')
    .map(m => ({ value: m, label: t(`inventory.disposal-methods.${m}`) }))

  const describe = (d: ItemDisposal) => [
    t(`inventory.disposal-methods.${d.method}`) + (d.recipient ? `: ${d.recipient}` : ''),
    d.tracking === 'counted' ? t('inventory.disposal.how-many', { count: d.quantity }) : null,
    d.value === null ? null : t('inventory.disposal.worth', { value: money(d.value, d.currency) }),
    t('inventory.disposal.proposed-by', { name: d.proposer ?? t('inventory.fault.someone') }),
  ].filter(Boolean).join(' · ')

  async function act(path: string, body: object, done: string): Promise<boolean> {
    refusal.value = null
    busy.value = true
    try {
      await $api(path, { method: 'POST', body })
      toast.add({ title: done, color: 'success' })
      await changed()
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
    finally {
      busy.value = false
    }
  }

  const propose = (itemId: string, d: DisposalDraft) => act(`/api/inventory/items/${itemId}/disposals`, {
    quantity: d.quantity, method: d.method, recipient: TAKES_RECIPIENT.includes(d.method) ? d.recipient : null, policeReference: d.method === 'stolen' ? d.policeReference : null,
  }, t('inventory.disposal.proposed'))
  const decide = (id: string, decision: 'approved' | 'declined') => act(`/api/inventory/disposals/${id}/decide`, { decision }, t(`inventory.disposal.${decision}`))
  const finish = (id: string) => act(`/api/inventory/disposals/${id}/done`, {}, t('inventory.disposal.done'))

  return { refusal, busy, methodItems, describe, propose, decide, finish }
}
