// A company's complimentary tickets for its contact (CO-49): the view, its facts, and withdrawing or
// cancelling an ask with a confirmation that says what happens.
import type { CompAsk, CompTickets } from '../../shared/views'

export async function useCompTickets(companyId: Ref<string>) {
  const { t } = useT()
  const dates = useDates()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { confirm } = useConfirm()
  const toast = useToast()
  const fetched = await useAPI<CompTickets>(() => `/api/companies/${encodeURIComponent(companyId.value)}/comps/asks`, { key: `companies:tickets:${companyId.value}` })
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

  const facts = computed(() => {
    const v = fetched.data.value
    if (!v) return []
    return [
      { label: t('companies.comps.fact.allowance'), value: t('companies.comps.fact.allowance-value', { count: v.places }), strong: true },
      { label: t('companies.tickets.fact.approval'), value: t(v.needsApproval ? 'companies.tickets.fact.approval-always' : 'companies.tickets.fact.approval-within') },
      { label: t('companies.tickets.fact.until'), value: v.endsOn ? dates.day(v.endsOn) : t('companies.comps.fact.no-end') },
    ]
  })

  async function cancel(ask: CompAsk) {
    const waiting = ask.state === 'requested'
    const words = waiting ? 'withdraw' : 'cancel'
    const thing = t('companies.comps.asks.tickets-for', { count: ask.quantity, name: ask.forName })
    if (!await confirm({ verb: t(`companies.tickets.${words}.verb`), thing, consequence: t(`companies.tickets.${words}.consequence`, { name: ask.forName }), button: t(`companies.tickets.${words}.button`) })) return
    refusal.value = null
    try {
      await $api(`/api/companies/${encodeURIComponent(companyId.value)}/comps/asks/${encodeURIComponent(ask.requestId)}/cancel` as string, { method: 'POST', body: {} })
      await fetched.refresh()
      toast.add({ title: t(`companies.tickets.${words}.done`, { name: ask.forName }), color: 'success' })
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
  }

  async function asked(issued: boolean, name: string) {
    await fetched.refresh()
    toast.add({ title: t(issued ? 'companies.tickets.ask.sent' : 'companies.tickets.ask.waiting', { name }), color: 'success' })
  }

  return { ...fetched, facts, refusal, cancel, asked }
}
