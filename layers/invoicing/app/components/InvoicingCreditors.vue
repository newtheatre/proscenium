<!-- We owe (S5's second tab): approved bills not yet paid, soonest due first, with the total and what
     is overdue above. -->
<script setup lang="ts">
interface Creditor { id: string, number: string, name: string, dueOn: string, owedMinor: number, daysOverdue: number }

const { t } = useT()
const { day } = useDates()
const text = useInvoiceText()
const { data, status, error, refresh } = await useAPI<{ currency: string | null, owedMinor: number, overdueMinor: number, bills: Creditor[] }>('/api/invoicing/creditors', { key: 'invoicing:creditors' })
const money = (minor: number) => text.money(minor, data.value?.currency ?? 'GBP')
const facts = computed(() => [
  { label: t('invoicing.screens.owed.we-owe-total'), value: money(data.value?.owedMinor ?? 0) },
  { label: t('invoicing.screens.owed.we-owe-overdue'), value: money(data.value?.overdueMinor ?? 0) },
])
const describe = (b: Creditor) => [b.number, t('invoicing.screens.invoices.due', { date: day(b.dueOn) }), text.overdue(b.daysOverdue)].filter(Boolean).join(' · ')
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <EmptyState
      v-if="!data?.bills.length"
      icon="i-lucide-file-input"
      :title="t('invoicing.screens.owed.we-owe-empty')"
    />
    <div
      v-else
      class="space-y-6"
    >
      <FactStrip
        :facts="facts"
        row
      />
      <RecordList :label="t('invoicing.screens.owed.we-owe')">
        <RecordListItem
          v-for="b in data.bills"
          :key="b.id"
          icon="i-lucide-file-input"
          :name="b.name"
          :description="describe(b)"
          :to="`/console/invoicing/bills/${b.id}`"
        >
          <span class="text-sm tabular-nums">{{ money(b.owedMinor) }}</span>
        </RecordListItem>
      </RecordList>
    </div>
  </DataBoundary>
</template>
