<!-- Stock reports (S14, BAR-43) for a range of days kept in the address, this month until one is
     chosen, at one location or all: what is held now and its value at last cost, how each item moved
     from the start of the range to its end, what was written off and why, and the counts approved. -->
<script setup lang="ts">
interface Measured { stockItemId: string, name: string, baseUnit: StockUnit, countUnitSize: number, packSize: number, packName: string }
interface Held extends Measured { locationId: string, location: string, quantity: number, valueMinor: number | null }
interface Moved extends Measured { locationId: string, location: string, opening: number, delivered: number, sold: number, wasted: number, adjusted: number, moved: number, closing: number }
interface Wasted extends Measured { reason: string, quantity: number, valueMinor: number | null }
interface Count { stocktakeId: string, location: string, approvedAt: number, items: number, valueMinor: number | null }
interface Reports { from: string, to: string, locations: { id: string, name: string }[], onHand: Held[], movement: Moved[], wastage: Wasted[], variance: Count[] }

const { t } = useT()
const route = useRoute()
const router = useRouter()
const { money } = await useMoney()
const { range: dayRange, dateTime } = useDates()
const { amount, base, counted } = useStockAmounts()

const ALL = 'all'
const chosen = (key: 'from' | 'to' | 'location') => (route.query[key] as string | undefined) || undefined
const query = computed(() => ({ from: chosen('from'), to: chosen('to'), location: chosen('location') }))
const range = computed({
  get: () => ({ start: chosen('from') ?? data.value?.from ?? '', end: chosen('to') ?? data.value?.to ?? '' }),
  set: (v: { start: string, end: string }) => v.start && v.end && void router.replace({ query: { ...route.query, from: v.start, to: v.end } }),
})
const location = computed({
  get: () => chosen('location') ?? ALL,
  set: (v: string) => void router.replace({ query: { ...route.query, location: v === ALL ? undefined : v } }),
})
const { data, status, error, refresh } = await useAPI<Reports>('/api/bar/stock/reports', { key: 'bar:stock-reports', query })

const locationItems = computed(() => [{ value: ALL, label: t('bar.screens.stock-levels.every-location') }, ...(data.value?.locations ?? []).map(l => ({ value: l.id, label: l.name }))])
// In the unit people count in, without the base units: a table of nine columns has no room for both.
const brief = (i: Measured, quantity: number) => i.countUnitSize === 1 ? base(i, quantity) : counted(i, quantity / i.countUnitSize)
const worth = (minor: number | null) => minor === null ? t('bar.screens.stock-reports.no-cost') : money(minor)
const sum = (rows: { valueMinor: number | null }[]) => rows.reduce((total, r) => total + (r.valueMinor ?? 0), 0)
const facts = computed(() => data.value
  ? [
      { label: t('bar.screens.stock-reports.held-value'), value: money(sum(data.value.onHand)), strong: true },
      { label: t('bar.screens.stock-reports.wasted-value'), value: money(sum(data.value.wastage)) },
      { label: t('bar.screens.stock-reports.variance-value'), value: money(sum(data.value.variance)) },
    ]
  : [])
const key = (r: { stockItemId: string, locationId: string }) => `${r.stockItemId}-${r.locationId}`
const where = computed(() => location.value === ALL ? [{ accessorKey: 'location', header: t('bar.screens.stock-reports.location') }] : [])

const heldColumns = computed(() => [
  { accessorKey: 'name', header: t('bar.screens.stock-levels.item') },
  ...where.value,
  { id: 'quantity', header: t('bar.screens.stock-reports.quantity') },
  { id: 'value', header: t('bar.screens.stock-reports.value') },
])
const MOVES = ['opening', 'delivered', 'sold', 'wasted', 'adjusted', 'moved', 'closing'] as const
const movedColumns = computed(() => [
  { accessorKey: 'name', header: t('bar.screens.stock-levels.item') },
  ...where.value,
  ...MOVES.map(m => ({ id: m, header: t(`bar.screens.stock-reports.moves.${m}`) })),
])
// On a phone: only the kinds of movement there were, in a line under the item.
const movedLine = (r: Moved) => MOVES.slice(1, -1).filter(m => r[m]).map(m => `${t(`bar.screens.stock-reports.moves.${m}`)} ${brief(r, r[m])}`).join(', ')
const wastedColumns = [
  { accessorKey: 'reason', header: t('bar.screens.stock-reports.reason') },
  { accessorKey: 'name', header: t('bar.screens.stock-levels.item') },
  { id: 'quantity', header: t('bar.screens.stock-reports.quantity') },
  { id: 'value', header: t('bar.screens.stock-reports.value') },
]
const countColumns = [
  { id: 'approved', header: t('bar.screens.stock-reports.approved') },
  { accessorKey: 'location', header: t('bar.screens.stock-reports.location') },
  { id: 'items', header: t('bar.screens.stock-reports.items') },
  { id: 'value', header: t('bar.screens.stock-reports.value') },
]
const countTo = (c: Count) => `/console/bar/stock/stocktakes/${c.stocktakeId}`
</script>

<template>
  <PageFrame
    :title="t('bar.navigation.stock-levels.label')"
    :description="data ? dayRange(data.from, data.to) : undefined"
  >
    <BarStockTabs />
    <div class="mb-6 flex flex-wrap items-end gap-2">
      <UFormField
        :label="t('bar.screens.stock-reports.days')"
        class="w-full sm:max-w-sm"
      >
        <FieldDateRange v-model="range" />
      </UFormField>
      <UFormField
        :label="t('bar.screens.stock-levels.location')"
        class="w-full sm:max-w-xs"
      >
        <USelectMenu
          v-model="location"
          :items="locationItems"
          value-key="value"
        />
      </UFormField>
    </div>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <div class="space-y-6">
          <FactStrip
            :facts="facts"
            row
          />

          <PageSection
            :title="t('bar.screens.stock-reports.held')"
            :description="t('bar.screens.stock-reports.held-about')"
          >
            <p
              v-if="!d.onHand.length"
              class="text-sm text-muted"
            >
              {{ t('bar.screens.stock-reports.held-none') }}
            </p>
            <TableOrList
              v-else
              :rows="d.onHand"
              :columns="heldColumns"
              :label="t('bar.screens.stock-reports.held')"
              :row-key="key"
              flush
            >
              <template #item="{ row: r }">
                <RecordListItem
                  :name="r.name"
                  :description="location === ALL ? r.location : undefined"
                >
                  <span class="text-sm font-medium tabular-nums">{{ amount(r, r.quantity) }}</span>
                  <template #below>
                    <span class="text-sm text-muted tabular-nums">{{ worth(r.valueMinor) }}</span>
                  </template>
                </RecordListItem>
              </template>
              <template #quantity-cell="{ row }">
                <span :class="['tabular-nums', row.original.quantity < 0 && 'text-error']">{{ amount(row.original, row.original.quantity) }}</span>
              </template>
              <template #value-cell="{ row }">
                <span :class="['tabular-nums', row.original.valueMinor === null && 'text-muted']">{{ worth(row.original.valueMinor) }}</span>
              </template>
            </TableOrList>
          </PageSection>

          <PageSection
            :title="t('bar.screens.stock-reports.movement')"
            :description="t('bar.screens.stock-reports.movement-about')"
          >
            <p
              v-if="!d.movement.length"
              class="text-sm text-muted"
            >
              {{ t('bar.screens.stock-reports.movement-none') }}
            </p>
            <TableOrList
              v-else
              :rows="d.movement"
              :columns="movedColumns"
              :label="t('bar.screens.stock-reports.movement')"
              :row-key="key"
              flush
            >
              <template #item="{ row: r }">
                <RecordListItem
                  :name="r.name"
                  :description="location === ALL ? r.location : undefined"
                >
                  <span class="text-sm font-medium tabular-nums">{{ t('bar.screens.stock-reports.from-to', { from: brief(r, r.opening), to: brief(r, r.closing) }) }}</span>
                  <template
                    v-if="movedLine(r)"
                    #below
                  >
                    <span class="text-sm text-muted">{{ movedLine(r) }}</span>
                  </template>
                </RecordListItem>
              </template>
              <template
                v-for="m in MOVES"
                :key="m"
                #[`${m}-cell`]="{ row }"
              >
                <span :class="['tabular-nums', !row.original[m] && 'text-muted', m === 'closing' && 'font-medium']">{{ brief(row.original, row.original[m]) }}</span>
              </template>
            </TableOrList>
          </PageSection>

          <PageSection :title="t('bar.screens.stock-reports.wastage')">
            <p
              v-if="!d.wastage.length"
              class="text-sm text-muted"
            >
              {{ t('bar.screens.stock-reports.wastage-none') }}
            </p>
            <TableOrList
              v-else
              :rows="d.wastage"
              :columns="wastedColumns"
              :label="t('bar.screens.stock-reports.wastage')"
              :row-key="(r: Wasted) => `${r.reason}-${r.stockItemId}`"
              flush
            >
              <template #item="{ row: r }">
                <RecordListItem
                  :name="r.name"
                  :description="r.reason"
                >
                  <span class="text-sm font-medium tabular-nums">{{ amount(r, r.quantity) }}</span>
                  <template #below>
                    <span class="text-sm text-muted tabular-nums">{{ worth(r.valueMinor) }}</span>
                  </template>
                </RecordListItem>
              </template>
              <template #quantity-cell="{ row }">
                <span class="tabular-nums">{{ amount(row.original, row.original.quantity) }}</span>
              </template>
              <template #value-cell="{ row }">
                <span :class="['tabular-nums', row.original.valueMinor === null && 'text-muted']">{{ worth(row.original.valueMinor) }}</span>
              </template>
            </TableOrList>
          </PageSection>

          <PageSection
            :title="t('bar.screens.stock-reports.variance')"
            :description="t('bar.screens.stock-reports.variance-about')"
          >
            <p
              v-if="!d.variance.length"
              class="text-sm text-muted"
            >
              {{ t('bar.screens.stock-reports.variance-none') }}
            </p>
            <TableOrList
              v-else
              :rows="d.variance"
              :columns="countColumns"
              :label="t('bar.screens.stock-reports.variance')"
              :to="countTo"
              flush
            >
              <template #item="{ row: c }">
                <RecordListItem
                  :name="c.location"
                  :description="dateTime(c.approvedAt)"
                  :to="countTo(c)"
                >
                  <span class="text-sm font-medium tabular-nums">{{ worth(c.valueMinor) }}</span>
                  <template #below>
                    <span class="text-sm text-muted">{{ t('bar.screens.stock-reports.items-differed', { count: c.items }) }}</span>
                  </template>
                </RecordListItem>
              </template>
              <template #approved-cell="{ row }">
                {{ dateTime(row.original.approvedAt) }}
              </template>
              <template #items-cell="{ row }">
                <span class="tabular-nums">{{ row.original.items }}</span>
              </template>
              <template #value-cell="{ row }">
                <span :class="['tabular-nums', row.original.valueMinor === null && 'text-muted']">{{ worth(row.original.valueMinor) }}</span>
              </template>
            </TableOrList>
          </PageSection>
        </div>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
