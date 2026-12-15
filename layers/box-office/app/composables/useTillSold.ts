// After a till sale (till proposal): what was made, with its reference and tickets, so the seller can
// email them, admit the buyer, or open the booking, until the till moves on to the next customer.
import type { Ref } from 'vue'
import type { TillRefusal } from './useTillPasses'

export interface TillSoldOrder { orderId: string, reference: string, buyer: string | null, performance: { id: string, title: string, startsAt: number } | null, lines: { id: string, band: string | null, ticketType: string, amountMinor: number, admitted: boolean }[], passes: { name: string, priceName: string, code: string | null, holder: string | null }[] }

/** `settled`: the till payment just taken that the panel sold something in, until the next customer. */
export function useTillSold(settled: () => string | null | undefined) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const sold = ref<TillSoldOrder[]>([])
  const refusal: Ref<TillRefusal | null> = ref(null)
  const busy = ref<string | null>(null)

  async function load(intent: string) {
    try {
      sold.value = (await $api<{ orders: TillSoldOrder[] }>('/api/box-office/desk/sold', { query: { intent } })).orders
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
  }
  watch(settled, (intent) => {
    sold.value = []
    refusal.value = null
    if (intent) void load(intent)
  }, { immediate: true })

  const waitingIn = (o: TillSoldOrder) => o.lines.filter(l => !l.admitted).length
  async function admit(o: TillSoldOrder) {
    if (!o.performance) return
    busy.value = o.orderId
    refusal.value = null
    try {
      await $api(`/api/box-office/performances/${o.performance.id}/door/admit` as string, { method: 'POST', body: { orderId: o.orderId, count: waitingIn(o), deviceLabel: 'Desk' } })
      const intent = settled()
      if (intent) await load(intent)
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
    finally {
      busy.value = null
    }
  }
  return { sold, refusal, busy, waitingIn, admit }
}
