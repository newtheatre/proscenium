<!-- Debtors and creditors (IE-18, wireframe S5). Owed to us: each customer with open invoices, most
     overdue first, in ageing bands, their invoices a table with what is owed on the right. We owe, for
     those who see bills: bills not yet paid, by due date. -->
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
type Owed = Debtor['invoices'][number]
const invoiceLine = (i: Owed) => [t('invoicing.screens.invoices.due', { date: day(i.dueOn) }), text.overdue(i.daysOverdue)].filter(Boolean).join(' · ')
const columns = computed(() => [
  { accessorKey: 'number', header: t('invoicing.screens.owed.number') },
  { accessorKey: 'dueOn', header: t('invoicing.screens.owed.due') },
  { accessorKey: 'daysOverdue', header: t('invoicing.screens.owed.overdue') },
  { accessorKey: 'owedMinor', header: t('invoicing.screens.owed.owed'), meta: figureColumn },
])
const invoiceTo = (i: Owed) => `/console/invoicing/invoices/${i.id}`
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
        <PageSection
          v-for="d in data.debtors"
          :key="d.key"
          :title="d.name"
          :description="describe(d)"
        >
          <template #actions>
            <span class="font-semibold tabular-nums">{{ money(d.owedMinor) }}</span>
          </template>
          <TableOrList
            :rows="d.invoices"
            :columns="columns"
            :label="t('invoicing.screens.owed.invoices-of', { name: d.name })"
            :to="invoiceTo"
            :row-key="i => i.id"
          >
            <template #item="{ row: i }">
              <RecordListItem
                icon="i-lucide-file-text"
                :name="i.number"
                :description="invoiceLine(i)"
                :to="invoiceTo(i)"
              >
                <span class="text-sm tabular-nums">{{ money(i.owedMinor) }}</span>
              </RecordListItem>
            </template>
            <template #number-cell="{ row }">
              <ULink
                :to="invoiceTo(row.original)"
                class="font-medium text-highlighted"
              >
                {{ row.original.number }}
              </ULink>
            </template>
            <template #dueOn-cell="{ row }">
              {{ day(row.original.dueOn) }}
            </template>
            <template #daysOverdue-cell="{ row }">
              <span :class="row.original.daysOverdue > 0 && 'text-warning'">{{ text.overdue(row.original.daysOverdue) ?? t('invoicing.screens.owed.bands.current') }}</span>
            </template>
            <template #owedMinor-cell="{ row }">
              {{ money(row.original.owedMinor) }}
            </template>
          </TableOrList>
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
