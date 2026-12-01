<!-- The Bar tab on a performance (BAR-45): what the bar took for the show, less refunds, at each outlet
     that traded for it, the top sellers and the sales refused. An opening trades for the performance
     that was next to end when it opened. Each outlet opens its sales. -->
<script setup lang="ts">
interface Outlet { outletId: string, outlet: string, amountMinor: number, currency: string, sales: number }
interface Top { variantId: string, label: string, quantity: number, amountMinor: number }
interface Opening { id: string, outlet: string, state: 'open' | 'closed' }

const props = defineProps<{ recordId: string }>()
const { t } = useT()
const { money } = await useMoney()
const { data, status, error, refresh } = await useAPI<{ currency: string, outlets: Outlet[], top: Top[], openings: Opening[], refusals: number }>(
  () => `/api/bar/performances/${props.recordId}`, { key: `bar:performance:${props.recordId}` })

const total = computed(() => (data.value?.outlets ?? []).reduce((sum, o) => sum + o.amountMinor, 0))
const sales = computed(() => (data.value?.outlets ?? []).reduce((sum, o) => sum + o.sales, 0))
const facts = computed(() => [
  { label: t('bar.screens.performance-tab.takings'), value: money(total.value), strong: true },
  { label: t('bar.screens.performance-tab.sales'), value: sales.value },
  { label: t('bar.screens.performance-tab.refusals'), value: data.value?.refusals ?? 0 },
])
const trading = computed(() => (data.value?.openings ?? []).filter(o => o.state === 'open').length)
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <EmptyState
      v-if="data && !data.openings.length"
      icon="i-lucide-wine"
      :title="t('bar.screens.performance-tab.none')"
      :description="t('bar.screens.performance-tab.none-help')"
    />
    <div
      v-else-if="data"
      class="space-y-6"
    >
      <FactStrip :facts="facts" />
      <p
        v-if="trading"
        class="text-sm text-muted"
      >
        {{ t('bar.screens.performance-tab.trading', { count: trading }) }}
      </p>
      <RecordList
        v-if="data.outlets.length"
        :label="t('bar.screens.performance-tab.outlets')"
        flush
      >
        <RecordListItem
          v-for="o in data.outlets"
          :key="`${o.outletId}-${o.currency}`"
          :to="`/console/bar/sales?outlet=${o.outletId}`"
          icon="i-lucide-store"
          :name="o.outlet"
          :description="t('bar.screens.openings.takings', { amount: money(o.amountMinor), count: o.sales })"
        />
      </RecordList>
      <RecordList
        v-if="data.top.length"
        :label="t('bar.screens.performance-tab.top')"
        flush
      >
        <RecordListItem
          v-for="s in data.top"
          :key="s.variantId"
          icon="i-lucide-trophy"
          :name="s.label"
          :description="t('bar.screens.performance-tab.sold', { count: s.quantity, amount: money(s.amountMinor) })"
        />
      </RecordList>
    </div>
  </DataBoundary>
</template>
