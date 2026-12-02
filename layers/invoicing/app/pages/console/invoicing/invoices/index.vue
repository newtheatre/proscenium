<!-- Invoices (IE-08, wireframe S1): drafts first, then what is owed by when it falls due, with
     overdue beside the badge. Search finds a number, party or reference; each row has a menu. -->
<script setup lang="ts">
import { invoicesList } from '../../../../../shared/lists'
import type { InvoiceListRow } from '../../../../composables/useInvoiceRowActions'
import type { InvoiceShown } from '../../../../composables/useInvoiceText'

definePageMeta({ layout: 'console' })

interface Row extends InvoiceListRow { issueOn: string | null, dueOn: string | null, totalMinor: number, allocatedMinor: number, state: string, currency: string, shown: InvoiceShown, overdueDays: number }

const ROUTE = '/api/invoicing/invoices'
const { t } = useT()
const { day } = useDates()
const text = useInvoiceText()
const answer = useNuxtData<{ canDraft?: boolean }>(`core:list:${ROUTE}`)
const rowActions = useInvoiceRowActions(() => refreshNuxtData(`core:list:${ROUTE}`))

const list = computed(() => ({
  ...invoicesList,
  filters: {
    state: { ...invoicesList.filters.state, label: t('invoicing.screens.list.column.state'), options: invoicesList.filters.state.options.map(o => ({ value: o.value, label: t(`invoicing.screens.list.state.${o.value}`) })) },
    production: { ...invoicesList.filters.production, label: t('invoicing.screens.list.filter.production') },
    issued: { ...invoicesList.filters.issued, label: t('invoicing.screens.list.column.issued'), presets: invoicesList.filters.issued.presets!.map(p => ({ value: p.value, label: t(`invoicing.screens.list.issued.${p.value}`) })) },
  },
  sorts: Object.fromEntries(Object.entries(invoicesList.sorts).map(([key, s]) => [key, { ...s, label: t(`invoicing.screens.list.column.${key}`) }])),
  columns: Object.fromEntries(Object.entries(invoicesList.columns).map(([key, c]) => [key, { ...c, label: t(`invoicing.screens.list.column.${key}`) }])),
  views: Object.fromEntries(Object.entries(invoicesList.views).map(([key, v]) => [key, { ...v, label: t(`invoicing.screens.list.view.${key}`) }])),
}))
const badge = (row: Row) => {
  const overdue = text.overdue(row.overdueDays)
  return overdue ? { tone: 'danger' as const, label: overdue } : text.state(row.shown)
}
const party = (row: Row) => row.billToName || t('invoicing.screens.invoices.untitled')
</script>

<template>
  <PageList
    :title="t('invoicing.navigation.invoices.label')"
    :route="ROUTE"
    :list="list"
    :row-label="(row: Row) => row.number ? t('invoicing.screens.invoices.numbered', { number: row.number, name: party(row) }) : t('invoicing.screens.invoices.draft-title', { name: party(row) })"
    :row-to="(row: Row) => `/console/invoicing/invoices/${row.id}`"
    :row-actions="rowActions"
    :empty="{ title: t('invoicing.screens.invoices.empty'), description: t('invoicing.screens.invoices.empty-help'), icon: 'i-lucide-receipt-text' }"
  >
    <template #primary>
      <PageActions :actions="answer.data.value?.canDraft ? [{ label: t('invoicing.screens.new.title'), icon: 'i-lucide-plus', to: '/console/invoicing/invoices/new' }] : []" />
    </template>
    <template #card-description="{ row }">
      <span class="inline-flex flex-wrap items-center gap-2">
        <StatusBadge v-bind="badge(row as Row)" />
        <span>{{ text.money((row as Row).totalMinor, (row as Row).currency) }}</span>
      </span>
    </template>
    <template #cell-number="{ row }">
      <span :class="(row as Row).number ? 'font-mono' : 'text-muted'">{{ (row as Row).number ?? t('invoicing.screens.invoices.states.draft') }}</span>
    </template>
    <template #cell-party="{ row }">
      {{ party(row as Row) }}
    </template>
    <template #cell-issued="{ row }">
      {{ (row as Row).issueOn ? day((row as Row).issueOn!) : '' }}
    </template>
    <template #cell-due="{ row }">
      {{ (row as Row).dueOn ? day((row as Row).dueOn!) : '' }}
    </template>
    <template #cell-total="{ row }">
      <span class="tabular-nums">{{ text.money((row as Row).totalMinor, (row as Row).currency) }}</span>
    </template>
    <template #cell-owed="{ row }">
      <span
        v-if="(row as Row).state === 'open'"
        class="tabular-nums"
      >{{ text.money((row as Row).totalMinor - (row as Row).allocatedMinor, (row as Row).currency) }}</span>
    </template>
    <template #cell-state="{ row }">
      <StatusBadge v-bind="badge(row as Row)" />
    </template>
  </PageList>
</template>
