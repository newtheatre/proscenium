<!-- Bar takings by payment method (S14, BAR-42) for a range of days kept in the address, this month
     until one is chosen: what came through each way of paying, less refunds that went back through it,
     each on the day the money moved. Below, the bar's income in the ledger for the same days, VAT
     included, and whether the two agree. Sales broken down any other way are in Reports. -->
<script setup lang="ts">
interface Method { accountId: string, label: string, currency: string, takenMinor: number, refundedMinor: number }
interface Takings { from: string, to: string, currency: string, methods: Method[], ledger: { currency: string, grossMinor: number }[] }

const { t } = useT()
const route = useRoute()
const router = useRouter()
const { money } = await useMoney()
const { range: dayRange } = useDates()
// The days chosen, kept in the address; none means this month, which the answer names.
const chosen = (key: 'from' | 'to') => (route.query[key] as string | undefined) || undefined
const query = computed(() => ({ from: chosen('from'), to: chosen('to') }))
const range = computed({
  get: () => ({ start: chosen('from') ?? data.value?.from ?? '', end: chosen('to') ?? data.value?.to ?? '' }),
  set: (v: { start: string, end: string }) => v.start && v.end && void router.replace({ query: { ...route.query, from: v.start, to: v.end } }),
})
const { data, status, error, refresh } = await useAPI<Takings>('/api/bar/takings', { key: 'bar:takings', query })

const net = (m: Method) => m.takenMinor - m.refundedMinor
const total = computed(() => (data.value?.methods ?? []).reduce((sum, m) => sum + net(m), 0))
const ledger = computed(() => (data.value?.ledger ?? []).reduce((sum, l) => sum + l.grossMinor, 0))
const difference = computed(() => total.value - ledger.value)
const facts = computed(() => [
  { label: t('bar.screens.takings.total'), value: money(total.value), strong: true },
  { label: t('bar.screens.takings.ledger'), value: money(ledger.value) },
  { label: t('bar.screens.takings.difference'), value: money(difference.value) },
])
const detail = (m: Method) => m.refundedMinor ? t('bar.screens.opening.method-refunded', { taken: money(m.takenMinor), refunded: money(m.refundedMinor) }) : undefined
</script>

<template>
  <PageFrame
    :title="t('bar.navigation.takings.label')"
    :description="data ? dayRange(data.from, data.to) : undefined"
  >
    <template #primary>
      <UButton
        icon="i-lucide-chart-column"
        color="neutral"
        variant="outline"
        :label="t('bar.screens.takings.sales-report')"
        to="/console/reports/bar.sales"
      />
    </template>
    <UFormField
      :label="t('bar.screens.takings.days')"
      class="mb-6 max-w-sm"
    >
      <FieldDateRange v-model="range" />
    </UFormField>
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
        <FactStrip :facts="facts" />
        <UAlert
          v-if="difference"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="t('bar.screens.takings.differs', { amount: money(Math.abs(difference)) })"
          :description="t('bar.screens.takings.differs-help')"
        />
        <p
          v-else-if="data.methods.length"
          class="text-sm text-muted"
        >
          {{ t('bar.screens.takings.agrees') }}
        </p>
        <EmptyState
          v-if="!data.methods.length"
          icon="i-lucide-scale"
          :title="t('bar.screens.takings.none')"
        />
        <RecordList
          v-else
          :label="t('bar.screens.opening.by-method')"
        >
          <RecordListItem
            v-for="m in data.methods"
            :key="`${m.accountId}-${m.currency}`"
            :name="m.label"
            :description="detail(m)"
          >
            <span class="text-sm font-medium tabular-nums">{{ money(net(m)) }}</span>
          </RecordListItem>
        </RecordList>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
