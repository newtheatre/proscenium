<!-- Debtors and creditors (IE-18, wireframe S5). Owed to us: each customer with open invoices, most
     overdue first, in ageing bands. We owe, for those who see bills: bills not yet paid, by due date. -->
<script setup lang="ts">
type Band = 'current' | '1-30' | '31-60' | '61-90' | 'over-90'
interface Debtor { key: string, name: string, owedMinor: number, daysOverdue: number, bands: Record<Band, number>, invoices: { id: string, number: string, dueOn: string, owedMinor: number, daysOverdue: number }[] }

const BANDS: Band[] = ['current', '1-30', '31-60', '61-90', 'over-90']
const { t } = useT()
const { day } = useDates()
const text = useInvoiceText()
const { data, status, error, refresh } = await useAPI<{ currency: string | null, totals: Record<Band, number>, debtors: Debtor[], canSeeBills: boolean }>('/api/invoicing/debtors', { key: 'invoicing:debtors' })
// The tab is in the address, so going back to it from a bill lands on the same tab.
const route = useRoute()
const tab = computed({
  get: () => route.query.tab === 'we-owe' && data.value?.canSeeBills ? 'we-owe' : 'to-us',
  set: value => navigateTo({ query: { ...route.query, tab: value === 'we-owe' ? value : undefined, show: undefined } }, { replace: true }),
})
const tabs = computed(() => [{ value: 'to-us', label: t('invoicing.screens.owed.to-us') }, { value: 'we-owe', label: t('invoicing.screens.owed.we-owe') }])
const { currency: theatreCurrency } = await useMoney()
const money = (minor: number) => text.money(minor, data.value?.currency ?? theatreCurrency.value)
const facts = computed(() => BANDS.map(b => ({ label: t(`invoicing.screens.owed.bands.${b}`), value: money(data.value?.totals[b] ?? 0) })))
// S5: each customer's own ageing, when their money falls in more than one band.
const ageing = (d: Debtor) => BANDS.filter(b => d.bands[b]).length < 2 ? '' : BANDS.filter(b => d.bands[b]).map(b => t('invoicing.screens.owed.band-amount', { band: t(`invoicing.screens.owed.bands.${b}`), amount: money(d.bands[b]) })).join(', ')
const describe = (d: Debtor) => [
  t('invoicing.screens.owed.count', { n: d.invoices.length, count: d.invoices.length }),
  text.overdue(d.daysOverdue),
  ageing(d),
].filter(Boolean).join(' · ')
const invoiceLine = (i: Debtor['invoices'][number]) => [t('invoicing.screens.invoices.due', { date: day(i.dueOn) }), text.overdue(i.daysOverdue)].filter(Boolean).join(' · ')
</script>

<template>
  <PageFrame
    :title="t('invoicing.navigation.owed.label')"
    :description="t('invoicing.screens.owed.help')"
  >
    <UTabs
      v-if="data?.canSeeBills"
      v-model="tab"
      :items="tabs"
      :content="false"
      class="mb-6"
      :aria-label="t('invoicing.navigation.owed.label')"
    />
    <InvoicingCreditors v-if="tab === 'we-owe'" />
    <DataBoundary
      v-else
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.debtors.length"
        icon="i-lucide-hourglass"
        :title="t('invoicing.screens.owed.empty')"
      />
      <div
        v-else
        class="space-y-6"
      >
        <FactStrip
          :facts="facts"
          row
        />
        <RecordList :label="t('invoicing.navigation.owed.label')">
          <RecordListItem
            v-for="d in data.debtors"
            :key="d.key"
            icon="i-lucide-building-2"
            :name="d.name"
            :description="describe(d)"
            align="start"
          >
            <span class="text-sm tabular-nums">{{ money(d.owedMinor) }}</span>
            <template #below>
              <ul class="mt-2 space-y-1 text-sm">
                <li
                  v-for="i in d.invoices"
                  :key="i.id"
                >
                  <ULink :to="`/console/invoicing/invoices/${i.id}`">
                    {{ i.number }}
                  </ULink>
                  <span class="text-muted"> · {{ money(i.owedMinor) }} · {{ invoiceLine(i) }}</span>
                </li>
              </ul>
            </template>
          </RecordListItem>
        </RecordList>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
