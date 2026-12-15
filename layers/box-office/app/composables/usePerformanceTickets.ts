// The Tickets tab on a performance (UI-48): where the night's sales stand, read from its set-up, and
// what it still needs. The set-up itself is one form with one Save, so it stays a page the tab links to.
interface NightSales {
  sales: { state: SaleState, onSaleAt: number | null, offSaleAt: number | null } | null
  pools: { capacity: number, claimed: number }[]
  checklist: { code: string, done: boolean }[]
  performance: { productionId: string }
}

export async function usePerformanceTickets(performanceId: () => string) {
  const { t } = useT()
  const { dateTime } = useDates()
  const opens = useConsoleOpens()
  const { data, status, error, refresh } = await useAPI<NightSales>(() => `/api/box-office/performances/${encodeURIComponent(performanceId())}/sales`, { key: `box-office:setup:${performanceId()}` })

  const seats = computed(() => seatsTaken(data.value?.pools ?? []))
  const badge = computed(() => saleStateBadge(data.value?.sales?.state ?? null, seats.value.capacity, t))
  const facts = computed(() => {
    const sales = data.value?.sales
    return [
      { label: t('box-office.performance-tickets.sold'), value: seats.value.capacity ? t('box-office.production-tickets.seats', seats.value) : t('box-office.performance-tickets.no-seats') },
      { label: t('box-office.setup.window.on-sale'), value: sales?.onSaleAt ? dateTime(sales.onSaleAt) : t('box-office.performance-tickets.on-sale-default') },
      { label: t('box-office.setup.window.off-sale'), value: sales?.offSaleAt ? dateTime(sales.offSaleAt) : t('box-office.performance-tickets.off-sale-default') },
    ]
  })
  // Only what is missing: a night with nothing missing says so through its badge.
  const missing = computed(() => {
    const d = data.value
    return d && d.checklist.some(c => !c.done) ? nightChecks(d.checklist, runSetUpUrl(d.performance.productionId), t) : []
  })
  const setUpTo = computed(() => {
    const to = `/console/box-office/performances/${encodeURIComponent(performanceId())}`
    return opens(to) ? to : undefined
  })
  return { data, status, error, refresh, badge, facts, missing, setUpTo }
}
