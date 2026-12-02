<!-- Bills (IE-19, IE-20, wireframe S3). An approver opens on "Waiting for my approval", which never
     holds a bill they logged (rule I-10); otherwise drafts, those waiting and approved ones by due
     date. Search finds a number or supplier; each row has a menu. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { billsList } from '../../../../../shared/lists'
import type { BillState } from '../../../../composables/useBill'

definePageMeta({ layout: 'console' })

interface Row { id: string, kind: 'invoice' | 'credit_note', number: string | null, supplier: string, issueOn: string | null, dueOn: string | null, totalMinor: number, allocatedMinor: number, state: BillState, currency: string, canPay: boolean }
type Tone = 'neutral' | 'info' | 'success' | 'warning'

const ROUTE = '/api/invoicing/bills'
const TONES: Record<BillState, Tone> = { draft: 'neutral', submitted: 'warning', open: 'info', closed: 'success' }
const { t } = useT()
const { day } = useDates()
const route = useRoute()
const text = useInvoiceText()
const toast = useToast()
const answer = useNuxtData<{ canLog?: boolean, canApprove?: boolean }>(`core:list:${ROUTE}`)
const approver = computed(() => !!answer.data.value?.canApprove)
// An approver opens on what waits for them, once, unless the address already names a view.
watch(approver, (yes) => {
  if (yes && !route.query.view) void navigateTo({ query: { ...route.query, view: 'waiting' } }, { replace: true })
}, { immediate: true })

const list = computed(() => ({
  ...billsList,
  filters: {
    state: { ...billsList.filters.state, label: t('invoicing.screens.list.column.state'), options: billsList.filters.state.options.map(o => ({ value: o.value, label: t(`invoicing.screens.bills.states.${o.value}`) })) },
    waiting: { ...billsList.filters.waiting, label: t('invoicing.screens.bills.waiting') },
    production: { ...billsList.filters.production, label: t('invoicing.screens.list.filter.production') },
    issued: { ...billsList.filters.issued, label: t('invoicing.screens.list.column.dated'), presets: billsList.filters.issued.presets!.map(p => ({ value: p.value, label: t(`invoicing.screens.list.issued.${p.value}`) })) },
  },
  sorts: { due: { ...billsList.sorts.due, label: t('invoicing.screens.list.column.due') }, issued: { ...billsList.sorts.issued, label: t('invoicing.screens.list.column.dated') } },
  columns: Object.fromEntries(Object.entries(billsList.columns).map(([key, c]) => [key, { ...c, label: t(`invoicing.screens.list.column.${key === 'issued' ? 'dated' : key}`) }])),
  views: Object.fromEntries(Object.entries(billsList.views).filter(([key]) => key !== 'waiting' || approver.value).map(([key, v]) => [key, { ...v, label: t(`invoicing.screens.bills.view.${key}`) }])),
}))

const name = (b: Row) => b.kind === 'credit_note'
  ? t('invoicing.screens.supplier-credit.numbered', { number: b.number ?? '', name: b.supplier })
  : b.number ? t('invoicing.screens.bills.numbered', { number: b.number, name: b.supplier }) : b.supplier
async function copy(b: Row) {
  await navigator.clipboard.writeText(b.number ?? '')
  toast.add({ title: t('invoicing.screens.list.copied', { number: b.number ?? '' }), color: 'success' })
}
const rowActions = (b: Row): DropdownMenuItem[] => [
  { label: t('invoicing.screens.list.open'), icon: 'i-lucide-arrow-right', to: `/console/invoicing/bills/${b.id}` },
  ...(b.canPay ? [{ label: t('invoicing.screens.bill.pay'), icon: 'i-lucide-banknote', to: `/console/invoicing/bills/${b.id}?then=payment` }] : []),
  ...(b.number ? [{ label: t('invoicing.screens.list.copy'), icon: 'i-lucide-copy', onSelect: () => { void copy(b) } }] : []),
]
</script>

<template>
  <PageList
    :title="t('invoicing.navigation.bills.label')"
    :route="ROUTE"
    :list="list"
    :row-label="name"
    :row-to="(b: Row) => `/console/invoicing/bills/${b.id}`"
    :row-actions="rowActions"
    :empty="{ title: t('invoicing.screens.bills.empty'), description: t('invoicing.screens.bills.empty-help'), icon: 'i-lucide-file-input' }"
  >
    <template #primary>
      <PageActions :actions="answer.data.value?.canLog ? [{ label: t('invoicing.screens.bills.new'), icon: 'i-lucide-plus', to: '/console/invoicing/bills/new' }] : []" />
    </template>
    <template #card-description="{ row }">
      <span class="inline-flex flex-wrap items-center gap-2">
        <StatusBadge
          :tone="TONES[(row as Row).state]"
          :label="t(`invoicing.screens.bills.states.${(row as Row).state}`)"
        />
        <span>{{ text.money((row as Row).totalMinor, (row as Row).currency) }}</span>
      </span>
    </template>
    <template #cell-number="{ row }">
      <span :class="(row as Row).number ? 'font-mono' : 'text-muted'">{{ (row as Row).number ?? t('invoicing.screens.bills.states.draft') }}</span>
    </template>
    <template #cell-supplier="{ row }">
      {{ (row as Row).supplier }}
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
      <StatusBadge
        :tone="TONES[(row as Row).state]"
        :label="t(`invoicing.screens.bills.states.${(row as Row).state}`)"
      />
    </template>
  </PageList>
</template>
