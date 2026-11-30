<!-- An opening (S6, BAR-41): one outlet's trading, named by its outlet, show and day. Its figures are
     paid sales less refunds that went through, as Reports counts them: takings, sales, the average
     sale, refunds, discounts and refusals, then takings by category and by payment method, the top
     sellers and the stock its sales used. Its sales are on Bar sales, filtered to it. -->
<script setup lang="ts">
interface Opening { id: string, outletId: string, outlet: string, operatingDay: string, state: 'open' | 'closed', openedAt: number, closedAt: number | null, performanceId: string | null, show: string | null, startsAt: number | null }
interface Summary {
  opening: Opening
  totals: { amountMinor: number, sales: number, refundedMinor: number, discountMinor: number }
  categories: { categoryId: string, category: string, quantity: number, amountMinor: number }[]
  methods: { accountId: string, label: string, takenMinor: number, refundedMinor: number }[]
  top: { variantId: string, label: string, quantity: number, amountMinor: number }[]
  stock: { stockItemId: string, name: string, baseUnit: StockUnit, countUnitSize: number, packSize: number, packName: string, quantity: number }[]
  refusals: number
}

const { t } = useT()
const route = useRoute()
const { money } = await useMoney()
const { day, time } = useDates()
const { amount } = useStockAmounts()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<Summary>(() => `/api/bar/openings/${id.value}`, { key: `bar:opening:${id.value}` })
const trail = computed(() => [{ label: t('bar.navigation.sales.label'), to: '/console/bar/sales' }])

const title = computed(() => {
  const o = data.value?.opening
  if (!o) return t('bar.navigation.sales.label')
  return o.show ? t('bar.screens.opening.title-show', { outlet: o.outlet, show: o.show, day: day(o.operatingDay) }) : t('bar.screens.openings.name', { outlet: o.outlet, day: day(o.operatingDay) })
})
const facts = computed(() => {
  const s = data.value
  if (!s) return []
  const { totals } = s
  return [
    { label: t('bar.screens.opening.takings'), value: money(totals.amountMinor), strong: true },
    { label: t('bar.screens.opening.sales'), value: totals.sales },
    { label: t('bar.screens.opening.average'), value: totals.sales ? money(Math.round(totals.amountMinor / totals.sales)) : '–' },
    { label: t('bar.screens.opening.refunds'), value: money(totals.refundedMinor) },
    { label: t('bar.screens.opening.discounts'), value: money(totals.discountMinor) },
    { label: t('bar.screens.opening.refusals'), value: s.refusals, to: s.refusals ? '/console/bar/age-checks' : undefined },
  ]
})
const hours = computed(() => {
  const o = data.value?.opening
  if (!o) return ''
  return o.closedAt ? t('bar.screens.opening.hours', { from: time(o.openedAt), to: time(o.closedAt) }) : t('bar.screens.openings.since', { time: time(o.openedAt) })
})
const methodLine = (m: Summary['methods'][number]) => m.refundedMinor ? t('bar.screens.opening.method-refunded', { taken: money(m.takenMinor), refunded: money(m.refundedMinor) }) : undefined
</script>

<template>
  <PageFrame
    :title="title"
    long-title
    :trail="trail"
  >
    <template #status>
      <StatusBadge
        v-if="data"
        :tone="data.opening.state === 'open' ? 'success' : 'neutral'"
        :label="t(`bar.screens.openings.states.${data.opening.state}`)"
      />
    </template>
    <template #primary>
      <UButton
        v-if="data"
        icon="i-lucide-receipt"
        color="neutral"
        variant="outline"
        :label="t('bar.screens.opening.see-sales')"
        :to="`/console/bar/sales?opening=${data.opening.id}`"
      />
    </template>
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
        <p class="text-sm text-muted">
          {{ hours }}
        </p>
        <FactStrip :facts="facts" />
        <EmptyState
          v-if="!data.totals.sales"
          icon="i-lucide-receipt"
          :title="t('bar.screens.opening.no-sales')"
        />
        <template v-else>
          <PageSection :title="t('bar.screens.opening.by-category')">
            <RecordList
              flush
              :label="t('bar.screens.opening.by-category')"
            >
              <RecordListItem
                v-for="c in data.categories"
                :key="c.categoryId"
                :name="c.category"
                :description="t('bar.screens.opening.items', { count: c.quantity })"
              >
                <span class="text-sm font-medium tabular-nums">{{ money(c.amountMinor) }}</span>
              </RecordListItem>
            </RecordList>
          </PageSection>
          <PageSection
            :title="t('bar.screens.opening.by-method')"
            :description="t('bar.screens.opening.by-method-help')"
          >
            <RecordList
              flush
              :label="t('bar.screens.opening.by-method')"
            >
              <RecordListItem
                v-for="m in data.methods"
                :key="m.accountId"
                :name="m.label"
                :description="methodLine(m)"
              >
                <span class="text-sm font-medium tabular-nums">{{ money(m.takenMinor - m.refundedMinor) }}</span>
              </RecordListItem>
            </RecordList>
          </PageSection>
          <PageSection :title="t('bar.screens.performance-tab.top')">
            <RecordList
              flush
              :label="t('bar.screens.performance-tab.top')"
            >
              <RecordListItem
                v-for="s in data.top"
                :key="s.variantId"
                :name="s.label"
                :description="t('bar.screens.performance-tab.sold', { count: s.quantity, amount: money(s.amountMinor) })"
              />
            </RecordList>
          </PageSection>
          <PageSection
            v-if="data.stock.length"
            :title="t('bar.screens.opening.stock-used')"
          >
            <RecordList
              flush
              :label="t('bar.screens.opening.stock-used')"
            >
              <RecordListItem
                v-for="s in data.stock"
                :key="s.stockItemId"
                :name="s.name"
                :to="`/console/bar/stock?q=${encodeURIComponent(s.name)}`"
              >
                <span class="text-sm tabular-nums">{{ amount(s, s.quantity) }}</span>
              </RecordListItem>
            </RecordList>
          </PageSection>
        </template>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
