// Sending Borrow kit's basket (S13, INV-20): the dates, what it is for and the lines, as one requested
// loan per department (L2). Alike items chosen together read as one line with their tags.
import type { BasketLine } from './useKitBasket'
import { rowKey } from '../utils/catalogue'

export function useKitRequest() {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const { dates, lines, remove, clear, departments } = useKitBasket()
  const purpose = ref('')
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const validate = () => needs({ dates: dates.value.end, purpose: purpose.value.trim() })

  const shown = computed(() => {
    const rows = new Map<string, { key: string, first: BasketLine, lines: BasketLine[] }>()
    for (const l of lines.value) {
      const key = rowKey(l.item)
      rows.set(key, { key, first: rows.get(key)?.first ?? l, lines: [...rows.get(key)?.lines ?? [], l] })
    }
    return [...rows.values()]
  })
  const removeAll = (row: { lines: BasketLine[] }) => { for (const l of row.lines) remove(l.item.id) }

  /** Sends the basket; true once sent, when the basket is empty again and the member is on My loans. */
  async function send(): Promise<boolean> {
    refusal.value = null
    try {
      const { loanIds } = await $api<{ loanIds: string[] }>('/api/inventory/requests', { method: 'POST', body: {
        startsOn: dates.value.start, dueBackOn: dates.value.end, purpose: purpose.value, lines: lines.value.map(l => ({ itemId: l.item.id, quantity: l.quantity })),
      } })
      clear()
      purpose.value = ''
      toast.add({ title: t('inventory.borrow.sent', { count: loanIds.length }), color: 'success' })
      await navigateTo('/members/kit/loans')
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
  }

  return { dates, purpose, refusal, validate, shown, removeAll, departments, send }
}
