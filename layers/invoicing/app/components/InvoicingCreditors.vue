<!-- We owe (S5's second tab): approved bills not yet paid, soonest due first, with the total and what
     is overdue above; or what the parent body has paid for bills, so a society can give the union one
     list (IE-23). -->
<script setup lang="ts">
interface Creditor { id: string, number: string, name: string, dueOn: string, owedMinor: number, daysOverdue: number }
interface ParentBodyPayment { id: string, number: string, name: string, paidOn: string, amountMinor: number, reference: string | null }

const { t } = useT()
const { day } = useDates()
const text = useInvoiceText()
const { data, status, error, refresh } = await useAPI<{ currency: string | null, owedMinor: number, overdueMinor: number, bills: Creditor[], parentBody: ParentBodyPayment[] }>('/api/invoicing/creditors', { key: 'invoicing:creditors' })
const { currency: theatreCurrency } = await useMoney()
const money = (minor: number) => text.money(minor, data.value?.currency ?? theatreCurrency.value)
// Which list is in the address, so going back from a bill keeps it.
const route = useRoute()
const show = computed({
  get: () => route.query.show === 'parent-body' && data.value?.parentBody.length ? 'parent-body' : 'owed',
  set: value => navigateTo({ query: { ...route.query, show: value === 'parent-body' ? value : undefined } }, { replace: true }),
})
const showItems = computed(() => [
  { value: 'owed', label: t('invoicing.screens.owed.show-owed') },
  { value: 'parent-body', label: t('invoicing.screens.owed.show-parent-body') },
])
const facts = computed(() => [
  { label: t('invoicing.screens.owed.we-owe-total'), value: money(data.value?.owedMinor ?? 0) },
  { label: t('invoicing.screens.owed.we-owe-overdue'), value: money(data.value?.overdueMinor ?? 0), tone: data.value?.overdueMinor ? 'warning' as const : undefined },
])
const describe = (b: Creditor) => [b.number, t('invoicing.screens.invoices.due', { date: day(b.dueOn) }), text.overdue(b.daysOverdue)].filter(Boolean).join(' · ')
const describePaid = (p: ParentBodyPayment) => [t('invoicing.screens.owed.parent-body-line', { number: p.number, date: day(p.paidOn) }), p.reference].filter(Boolean).join(' · ')
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <div
      v-if="data"
      class="space-y-6"
    >
      <UToggleGroup
        v-if="data.parentBody.length"
        :model-value="show"
        :items="showItems"
        attached
        color="neutral"
        variant="outline"
        active-color="neutral"
        active-variant="solid"
        :aria-label="t('invoicing.screens.owed.show')"
        @update:model-value="$event && (show = $event as 'owed' | 'parent-body')"
      />
      <template v-if="show === 'owed'">
        <EmptyState
          v-if="!data.bills.length"
          icon="i-lucide-file-input"
          :title="t('invoicing.screens.owed.we-owe-empty')"
        />
        <template v-else>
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
        </template>
      </template>
      <RecordList
        v-else
        :label="t('invoicing.screens.owed.show-parent-body')"
      >
        <RecordListItem
          v-for="p in data.parentBody"
          :key="`${p.id}:${p.paidOn}:${p.amountMinor}`"
          icon="i-lucide-landmark"
          :name="p.name"
          :description="describePaid(p)"
          :to="`/console/invoicing/bills/${p.id}`"
        >
          <span class="text-sm tabular-nums">{{ money(p.amountMinor) }}</span>
        </RecordListItem>
      </RecordList>
    </div>
  </DataBoundary>
</template>
