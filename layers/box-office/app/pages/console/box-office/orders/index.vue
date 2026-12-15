<!-- Orders (Box office specification, part 6): every order past the basket, newest first. Reserved
     and paid orders are the default view; filters narrow to a show or one performance, and search
     finds a booking reference or a buyer by name or address. Each row opens the order. -->
<script setup lang="ts">
import { ordersList } from '../../../../../shared/lists'

definePageMeta({ layout: 'console' })

interface Row { id: string, reference: string, state: OrderState, channel: string, buyer: string | null, show: string | null, startsAt: number | null, currency: string, totalMinor: number, createdAt: number, complimentary?: boolean, pass?: OrderPass | null }

const { t } = useT()
const { dateTime, day } = useDates()
const { money } = await useMoney()

// The sales report is reached from here: Reports' own where the viewer may open Reports, else Box office's page.
const entries = useConsoleEntries()
const salesReport = computed(() => {
  if (!entries.value.has('box-office.reports')) return undefined
  return entries.value.has('reports.reports') ? '/console/reports/box-office.sales-and-attendance' : '/console/box-office/reports/sales'
})

const list = computed(() => ({
  ...ordersList,
  filters: {
    state: { ...ordersList.filters.state, label: t('box-office.orders.column.state'), options: ordersList.filters.state.options.map(o => ({ value: o.value, label: t(`box-office.orders.state.${o.value}`) })) },
    channel: { ...ordersList.filters.channel, label: t('box-office.orders.filter.channel'), options: ordersList.filters.channel.options.map(o => ({ value: o.value, label: t(`box-office.orders.channel.${o.value}`) })) },
    show: { ...ordersList.filters.show, label: t('box-office.orders.filter.show') },
    performance: { ...ordersList.filters.performance, label: t('box-office.orders.filter.performance') },
  },
  sorts: { created: { ...ordersList.sorts.created, label: t('box-office.orders.column.created') } },
  columns: Object.fromEntries(Object.entries(ordersList.columns).map(([key, c]) => [key, { ...c, label: t(`box-office.orders.column.${key}`) }])),
  views: Object.fromEntries(Object.entries(ordersList.views).map(([key, v]) => [key, { ...v, label: t(`box-office.orders.view.${key}`) }])),
}))
</script>

<template>
  <PageList
    :title="t('box-office.navigation.orders.label')"
    route="/api/box-office/orders"
    :list="list"
    :row-label="(row: Row) => t('box-office.orders.row', { reference: row.reference })"
    :row-to="(row: Row) => `/console/box-office/orders/${encodeURIComponent(row.id)}`"
    :empty="{ title: t('box-office.orders.empty.title'), description: t('box-office.orders.empty.description'), icon: 'i-lucide-receipt' }"
  >
    <template
      v-if="salesReport"
      #primary
    >
      <UButton
        :label="t('box-office.navigation.reports.label')"
        :to="salesReport"
        icon="i-lucide-chart-column"
        color="neutral"
        variant="outline"
      />
    </template>
    <!-- A phone's card is titled by the reference, so its first line is where the order stands and what it comes to. -->
    <template #card-description="{ row }">
      <span class="inline-flex flex-wrap items-center gap-2">
        <StatusBadge v-bind="orderStateBadge(row, t)" />
        <span v-if="!row.pass?.only">{{ money(row.totalMinor, row.currency) }}</span>
        <span v-if="row.pass">{{ row.pass.name }}</span>
      </span>
    </template>
    <template #cell-reference="{ row }">
      <span class="font-mono">{{ row.reference }}</span>
    </template>
    <template #cell-buyer="{ row }">
      {{ row.buyer ?? t('box-office.orders.no-buyer') }}
    </template>
    <template #cell-show="{ row }">
      <span v-if="row.show && row.startsAt">{{ row.show }}, {{ dateTime(row.startsAt) }}</span>
    </template>
    <template #cell-state="{ row }">
      <StatusBadge v-bind="orderStateBadge(row, t)" />
    </template>
    <template #cell-total="{ row }">
      <span class="inline-flex items-center gap-2">
        <span v-if="!row.pass?.only">{{ money(row.totalMinor, row.currency) }}</span>
        <UBadge
          v-if="row.pass"
          color="neutral"
          variant="subtle"
          icon="i-lucide-ticket"
          :label="row.pass.name"
        />
      </span>
    </template>
    <template #cell-created="{ row }">
      {{ day(row.createdAt) }}
    </template>
  </PageList>
</template>
