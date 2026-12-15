<!-- Bar tabs (S17): every tab, filtered by kind, state, outlet and the days it opened, and narrowed by a
     name, all kept in the address. "Owed" is the open staff tabs, oldest first. A row opens the tab.
     A table on a laptop, a list on a phone. -->
<script setup lang="ts">
import { watchDebounced } from '@vueuse/core'

type State = 'open' | 'settling' | 'settled' | 'written_off' | 'joined'
type Kind = 'staff' | 'floating'
interface Row { id: string, name: string | null, kind: Kind, outlet: string | null, openedAt: number, sales: number, totalMinor: number, limitMinor: number | null, state: State, closedEmpty: boolean }

const { t } = useT()
const route = useRoute()
const router = useRouter()
const { money } = await useMoney()
const { dateTime } = useDates()

const ALL = ALL_VALUES
const param = useAddressFilter()
const kind = param('kind')
const state = param('state')
const outlet = param('outlet')
const view = computed({
  get: () => route.query.owed === 'yes' ? 'owed' : 'all',
  set: (v: string) => void router.replace({ query: { ...route.query, owed: v === 'owed' ? 'yes' : undefined } }),
})
const days = computed({
  get: () => ({ start: (route.query.from as string | undefined) ?? '', end: (route.query.to as string | undefined) ?? '' }),
  set: (v: { start: string, end: string }) => void router.replace({ query: { ...route.query, from: v.start || undefined, to: v.end || undefined } }),
})
const filtersOn = computed(() => [kind, state, outlet].filter(f => f.value !== ALL).length + (days.value.start ? 1 : 0))
const clearFilters = () => void router.replace({ query: { ...route.query, kind: undefined, state: undefined, outlet: undefined, from: undefined, to: undefined } })
const name = ref((route.query.name as string | undefined) ?? '')
watchDebounced(name, v => void router.replace({ query: { ...route.query, name: v.trim() || undefined } }), { debounce: 300 })
const query = computed(() => ({
  owed: route.query.owed === 'yes' ? 'yes' : undefined,
  name: (route.query.name as string | undefined) || undefined,
  kind: kind.value === ALL ? undefined : kind.value,
  state: state.value === ALL ? undefined : state.value,
  outlet: outlet.value === ALL ? undefined : outlet.value,
  from: (route.query.from as string | undefined) || undefined,
  to: (route.query.to as string | undefined) || undefined,
}))
const { data, status, error, refresh } = await useAPI<{ rows: Row[], outlets: { id: string, name: string }[] }>('/api/bar/tabs/list', { key: 'bar:tabs', query })

const states: State[] = ['open', 'settling', 'settled', 'written_off', 'joined']
const stateLabel = (s: State) => t(`bar.screens.tabs.states.${s}`)
// A tab closed owing nothing is stored as paid until the bar has a closed state of its own (week review ruling 4).
const rowState = (r: Row) => r.closedEmpty ? { label: t('bar.screens.tabs.closed-empty'), tone: 'neutral' as const } : { label: stateLabel(r.state), tone: tone(r.state) }
const tone = (s: State) => s === 'settled' ? 'success' as const : s === 'open' || s === 'settling' ? 'warning' as const : 'neutral' as const
const nameOf = (r: Row) => r.name ?? t('bar.screens.tabs.no-name')
const views = computed(() => [{ value: 'all', label: t('bar.screens.tabs.everything') }, { value: 'owed', label: t('bar.screens.tabs.owed') }])
const kindItems = computed(() => [{ value: ALL, label: t('bar.screens.tabs.every-kind') }, ...(['staff', 'floating'] as const).map(k => ({ value: k, label: t(`bar.screens.tabs.kinds.${k}`) }))])
const stateItems = computed(() => [{ value: ALL, label: t('bar.screens.tabs.every-state') }, ...states.map(s => ({ value: s, label: stateLabel(s) }))])
const outletItems = computed(() => [{ value: ALL, label: t('bar.screens.tabs.every-outlet') }, ...(data.value?.outlets ?? []).map(o => ({ value: o.id, label: o.name }))])
const columns = computed(() => [
  { id: 'name', header: t('bar.screens.tabs.name') },
  { id: 'kind', header: t('bar.screens.tabs.kind') },
  { id: 'outlet', header: t('bar.screens.tabs.outlet') },
  { id: 'opened', header: t('bar.screens.tabs.opened') },
  { accessorKey: 'sales', header: t('bar.screens.tabs.sales'), meta: figureColumn },
  { id: 'total', header: t('bar.screens.tabs.total'), meta: figureColumn },
  { id: 'state', header: t('bar.screens.tabs.state-heading') },
])
const link = (r: Row) => `/console/bar/tabs/${r.id}`
</script>

<template>
  <PageFrame :title="t('bar.navigation.tabs.label')">
    <TabStrip class="mb-4">
      <UTabs
        v-model="view"
        :items="views"
        :content="false"
        variant="link"
      />
    </TabStrip>
    <div class="mb-6 flex items-end gap-2">
      <UFormField
        :label="t('bar.screens.tabs.find')"
        class="min-w-0 flex-1 sm:max-w-xs"
      >
        <UInput
          v-model="name"
          icon="i-lucide-search"
          :placeholder="t('bar.screens.tabs.find-placeholder')"
        />
      </UFormField>
      <FilterPanel
        v-if="view === 'all'"
        :count="filtersOn"
        @clear="clearFilters"
      >
        <UFormField :label="t('bar.screens.tabs.kind')">
          <USelect
            v-model="kind"
            :items="kindItems"
          />
        </UFormField>
        <UFormField :label="t('bar.screens.tabs.state-heading')">
          <USelect
            v-model="state"
            :items="stateItems"
          />
        </UFormField>
        <UFormField :label="t('bar.screens.tabs.outlet')">
          <USelectMenu
            v-model="outlet"
            :items="outletItems"
            value-key="value"
          />
        </UFormField>
        <UFormField :label="t('bar.screens.tabs.opened-between')">
          <FieldDateRange v-model="days" />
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
          v-if="!d.rows.length"
          :title="view === 'owed' ? t('bar.screens.tabs.owed-empty.title') : t('bar.screens.tabs.empty.title')"
          :description="view === 'owed' ? t('bar.screens.tabs.owed-empty.description') : t('bar.screens.tabs.empty.description')"
          icon="i-lucide-notebook-pen"
        />
        <TableOrList
          v-if="d.rows.length"
          :rows="d.rows"
          :columns="columns"
          :label="t('bar.navigation.tabs.label')"
          :to="link"
        >
          <template #item="{ row: r }">
            <RecordListItem
              :to="link(r)"
              :name="nameOf(r)"
              :description="[t(`bar.screens.tabs.kinds.${r.kind}`), r.outlet, dateTime(r.openedAt), r.state === 'open' ? null : rowState(r).label].filter(Boolean).join(' · ')"
            >
              <span class="text-sm font-medium tabular-nums">{{ money(r.totalMinor) }}</span>
            </RecordListItem>
          </template>
          <template #name-cell="{ row }">
            <ULink
              :to="link(row.original)"
              class="font-medium"
            >
              {{ nameOf(row.original) }}
            </ULink>
          </template>
          <template #kind-cell="{ row }">
            {{ t(`bar.screens.tabs.kinds.${row.original.kind}`) }}
          </template>
          <template #outlet-cell="{ row }">
            {{ row.original.outlet ?? '' }}
          </template>
          <template #opened-cell="{ row }">
            {{ dateTime(row.original.openedAt) }}
          </template>
          <template #total-cell="{ row }">
            {{ money(row.original.totalMinor) }}
          </template>
          <template #state-cell="{ row }">
            <StatusBadge
              :tone="rowState(row.original).tone"
              :label="rowState(row.original).label"
            />
          </template>
        </TableOrList>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
