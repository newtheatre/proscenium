// FE-25: what a production's labels and price list share: its works less the withdrawn ones, each
// work's price as printed, and the print button (usePrint, titled for the page that prints).
import type { Work, WorksView } from '../../shared/works'

export async function usePrintedWorks(title: () => string) {
  const { t } = useT()
  const { money } = useMoneyText()
  const route = useRoute()
  const id = computed(() => String(route.params.production))
  const { data, status, error, refresh } = await useAPI<WorksView>(() => `/api/festival/productions/${encodeURIComponent(id.value)}/works`, { key: `festival:works:${id.value}` })
  const printed = computed(() => (data.value?.works ?? []).filter(w => w.state !== 'withdrawn'))
  const price = (w: Work) => w.sale === 'for-sale' && w.price !== null ? money(w.price, data.value!.currency) : t(`festival.works.sale.${w.sale}`)
  const { printedAt, print } = usePrint(() => [title(), data.value?.title].filter(Boolean).join(' - '))
  const actions = computed(() => [{ label: t('festival.sheet.print'), icon: 'i-lucide-printer', onSelect: print }])
  const back = computed(() => [{ label: data.value?.title ?? t('festival.record-tabs.works.label'), to: `/console/programme/productions/${id.value}?tab=festival.works` }])
  return { data, status, error, refresh, printed, price, actions, back, printedAt }
}
