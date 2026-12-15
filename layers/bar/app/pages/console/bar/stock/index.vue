<!-- Stock (S7): how much of each item every location holds, in the unit people count in. A level below
     nought is shown in words, as a sign that a delivery or a count is missing; stock never stops a
     sale. A location that has never held an item shows a dash. Pressing a row reads how the item
     moved; its menu writes stock off or moves it between locations. Setting up items and locations
     is in Admin. A table on a laptop, a list on a phone; a right click on a row is its menu. -->
<script setup lang="ts">
import { watchDebounced } from '@vueuse/core'
import type { StockAct, StockLevelItem as Item, StockMovement as Movement } from '../../../../composables/useBarStockLevels'

const { t } = useT()
const route = useRoute()
const router = useRouter()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { entryUnits } = useStockAmounts()
const { amount } = useBarStockLevelWords()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<{ items: Item[], locations: { id: string, name: string }[], wastageReasons: { id: string, label: string }[], can: { receive: boolean, waste: boolean } }>('/api/bar/stock/levels', { key: 'bar:stock-levels' })

const ALL = 'all'
const location = computed({
  get: () => (route.query.location as string | undefined) ?? ALL,
  set: (v: string) => void router.replace({ query: { ...route.query, location: v === ALL ? undefined : v } }),
})
const showing = computed({
  get: () => (route.query.show as string | undefined) ?? ALL,
  set: (v: string) => void router.replace({ query: { ...route.query, show: v === ALL ? undefined : v } }),
})
const search = ref((route.query.q as string | undefined) ?? '')
watchDebounced(search, v => void router.replace({ query: { ...route.query, q: v.trim() || undefined } }), { debounce: 300 })

const filtersOn = computed(() => Number(location.value !== ALL) + Number(showing.value !== ALL))
const clearFilters = () => void router.replace({ query: { ...route.query, location: undefined, show: undefined } })
const locationItems = computed(() => [{ value: ALL, label: t('bar.screens.stock-levels.every-location') }, ...(data.value?.locations ?? []).map(l => ({ value: l.id, label: l.name }))])
const showItems = computed(() => [
  { value: ALL, label: t('bar.screens.stock-levels.show-all') },
  { value: 'low', label: t('bar.screens.stock-levels.show-low') },
  { value: 'below-zero', label: t('bar.screens.stock-levels.show-below-zero') },
])
const shown = (i: Item) => location.value === ALL ? (i.levels.length ? i.total : null) : levelAt(i, location.value)
const rows = computed(() => (data.value?.items ?? []).filter((i) => {
  const q = ((route.query.q as string | undefined) ?? '').toLowerCase()
  if (q && !i.name.toLowerCase().includes(q)) return false
  if (showing.value === 'low') return i.low
  if (showing.value === 'below-zero') return isMissing(i)
  return true
}))

const columns = computed(() => [
  { accessorKey: 'name', header: t('bar.screens.stock-levels.item') },
  ...(location.value === ALL ? (data.value?.locations ?? []).map(l => ({ id: `at-${l.id}`, header: l.name, meta: figureColumn })) : []),
  { id: 'total', header: location.value === ALL ? t('bar.screens.stock-levels.total') : t('bar.screens.stock-levels.here'), meta: figureColumn },
  { id: 'state', header: t('bar.screens.stock-levels.state') },
  { id: 'actions' },
])

// Write off, or move: one item, an amount typed in its count unit, its packs or its base unit.
const act = ref<StockAct | null>(null)
function open(kind: 'waste' | 'move', item: Item) {
  const from = location.value !== ALL ? location.value : item.levels.find(l => l.quantity > 0)?.locationId ?? data.value?.locations[0]?.id ?? ''
  act.value = { kind, item, locationId: from, toLocationId: data.value?.locations.find(l => l.id !== from)?.id ?? '', reasonId: '', quantity: null, unit: entryUnits(item)[0]!.value }
}

// How an item moved, newest first.
const history = ref<{ item: Item, rows: Movement[] } | null>(null)
async function openHistory(item: Item) {
  try {
    const answer = await $api<{ movements: Movement[] }>('/api/bar/stock/movements', { query: { item: item.id } })
    history.value = { item, rows: answer.movements }
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, description: toRefusal(e).remedy, color: 'error' })
  }
}
function actions(i: Item) {
  return [
    ...(data.value?.can.waste ? [{ label: t('bar.screens.stock-levels.waste'), icon: 'i-lucide-trash-2', onSelect: () => open('waste', i) }] : []),
    ...(data.value?.can.receive && (data.value?.locations.length ?? 0) > 1 ? [{ label: t('bar.screens.stock-levels.move'), icon: 'i-lucide-arrow-right-left', onSelect: () => open('move', i) }] : []),
    { label: t('bar.screens.stock-levels.history'), icon: 'i-lucide-history', onSelect: () => openHistory(i) },
  ]
}

// UTable's row handlers fall through TableOrList; on a phone they land on the list itself, with no row.
const menuItems = shallowRef<ReturnType<typeof rowMenu>>([])
const touch = useScreenQuery('(hover: none)')
function menuFor(event: Event, row?: { original: Item }) {
  menuItems.value = row?.original ? rowMenu(actions(row.original), undefined, t('core.list.open-new-tab')) : []
  if (!menuItems.value.length) event.stopPropagation()
}
function pressed(_event: Event, row?: { original: Item }) {
  if (row?.original) void openHistory(row.original)
}
// Off a row (the headings) this menu stays shut; a phone's row opens its own and stops there.
function outsideRow(event: Event) {
  if (!(event.target as HTMLElement).closest('tbody tr, li')) event.stopPropagation()
}
</script>

<template>
  <PageFrame :title="t('bar.navigation.stock-levels.label')">
    <template #primary>
      <UButton
        v-if="data?.can.receive"
        to="/console/bar/stock/deliveries/new"
        icon="i-lucide-truck"
        :label="t('bar.screens.deliveries.record')"
      />
    </template>
    <BarStockTabs />
    <div class="mb-6 flex items-end gap-2">
      <UFormField
        :label="t('bar.screens.stock-levels.find')"
        class="min-w-0 flex-1 sm:max-w-xs"
      >
        <UInput
          v-model="search"
          icon="i-lucide-search"
          :placeholder="t('bar.screens.stock-levels.find-placeholder')"
        />
      </UFormField>
      <FilterPanel
        :count="filtersOn"
        @clear="clearFilters"
      >
        <UFormField :label="t('bar.screens.stock-levels.location')">
          <USelectMenu
            v-model="location"
            :items="locationItems"
            value-key="value"
          />
        </UFormField>
        <UFormField :label="t('bar.screens.stock-levels.show')">
          <USelect
            v-model="showing"
            :items="showItems"
          />
        </UFormField>
      </FilterPanel>
    </div>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <EmptyState
          v-if="!d.items.length"
          :title="t('bar.screens.stock-levels.empty.title')"
          :description="t('bar.screens.stock-levels.empty.description')"
          icon="i-lucide-package"
        />
        <p
          v-else-if="!rows.length"
          class="text-sm text-muted"
        >
          {{ t('bar.screens.stock-levels.no-match') }}
        </p>
        <UContextMenu
          v-if="rows.length"
          :modal="false"
          :items="menuItems"
          :disabled="touch"
        >
          <div
            class="[&_tbody_tr]:cursor-pointer"
            @contextmenu.capture="outsideRow"
          >
            <TableOrList
              :rows="rows"
              :columns="columns"
              :label="t('bar.navigation.stock-levels.label')"
              :on-select="pressed"
              :on-contextmenu="menuFor"
            >
              <!-- On a phone: one row an item, its level at each location under its name. -->
              <template #item="{ row: i }">
                <RecordListItem :name="i.name">
                  <template
                    v-if="location === ALL && d.locations.length > 1"
                    #description
                  >
                    <span
                      v-for="l in d.locations"
                      :key="l.id"
                      class="block"
                    >{{ l.name }}: <span :class="['tabular-nums', (levelAt(i, l.id) ?? 0) < 0 && 'text-error']">{{ amount(i, levelAt(i, l.id)) }}</span></span>
                  </template>
                  <span :class="['text-sm font-medium tabular-nums', (shown(i) ?? 0) < 0 && 'text-error', shown(i) === null && 'text-muted']">{{ amount(i, shown(i)) }}</span>
                  <RowActions
                    :label="t('bar.screens.stock.item-actions', { name: i.name })"
                    :items="actions(i)"
                  />
                  <template
                    v-if="i.low || isMissing(i)"
                    #below
                  >
                    <StatusBadge
                      v-if="isMissing(i)"
                      tone="danger"
                      :label="t('bar.screens.stock-levels.missing')"
                    />
                    <StatusBadge
                      v-else
                      tone="warning"
                      :label="t('bar.screens.stock.low')"
                    />
                  </template>
                </RecordListItem>
              </template>
              <template #name-cell="{ row }">
                <span class="font-medium">{{ row.original.name }}</span>
              </template>
              <template
                v-for="l in d.locations"
                :key="l.id"
                #[`at-${l.id}-cell`]="{ row }"
              >
                <span :class="['tabular-nums', (levelAt(row.original, l.id) ?? 0) < 0 && 'text-error', levelAt(row.original, l.id) === null && 'text-muted']">{{ amount(row.original, levelAt(row.original, l.id)) }}</span>
              </template>
              <template #total-cell="{ row }">
                <span :class="['font-medium tabular-nums', (shown(row.original) ?? 0) < 0 && 'text-error', shown(row.original) === null && 'text-muted']">{{ amount(row.original, shown(row.original)) }}</span>
              </template>
              <template #state-cell="{ row }">
                <StatusBadge
                  v-if="isMissing(row.original)"
                  tone="danger"
                  :label="t('bar.screens.stock-levels.missing')"
                />
                <StatusBadge
                  v-else-if="row.original.low"
                  tone="warning"
                  :label="t('bar.screens.stock.low')"
                />
              </template>
              <template #actions-cell="{ row }">
                <RowActions
                  :label="t('bar.screens.stock.item-actions', { name: row.original.name })"
                  :items="actions(row.original)"
                />
              </template>
            </TableOrList>
          </div>
        </UContextMenu>
      </template>
    </DataBoundary>

    <BarStockAct
      v-if="data"
      v-model:act="act"
      :locations="data.locations"
      :reasons="data.wastageReasons"
      :refresh="refresh"
    />
    <BarStockHistory
      v-if="data"
      v-model:history="history"
      :locations="data.locations"
    />
  </PageFrame>
</template>
