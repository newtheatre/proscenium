// A basket with nothing to pay (BAR-20), such as tap water: there is no payment to take, so the panel
// completes it itself, in live mode too. `done` starts the next customer's basket.
export function useBarFreeSale(done: () => void) {
  const { $api } = useNuxtApp()
  const { t } = useT()
  const toast = useToast()
  const { toRefusal } = useRefusal()
  const completing = ref(false)
  const problem = ref<ReturnType<typeof toRefusal> | null>(null)

  async function complete(basket: Record<string, unknown>) {
    completing.value = true
    problem.value = null
    try {
      await $api('/api/bar/sales/free', { method: 'POST', body: basket, headers: { 'idempotency-key': String(basket.clientKey) } })
      toast.add({ id: 'bar-till', title: t('bar.desk.free.done'), color: 'success', icon: 'i-lucide-check' })
      done()
    }
    catch (e) {
      problem.value = toRefusal(e)
    }
    finally {
      completing.value = false
    }
  }

  return { completing, problem, complete }
}
