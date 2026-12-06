<!-- Passes (BO-64; mock-up approved by Matt 2026-11-18): each pass with its prices, on sale or not,
     and who holds it. A pass is made and changed on its own page (passes/[id]); retired ones fold away. -->
<script setup lang="ts">
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { offer } = useUndo()
const { money } = await useMoney()
const { day } = useDates()
const { data, status, error, refresh } = await useAPI<PassTypeListing>('/api/box-office/pass-types', { key: 'box-office:pass-types' })

const active = computed(() => (data.value?.rows ?? []).filter(p => p.active))
const retired = computed(() => (data.value?.rows ?? []).filter(p => !p.active))
const retiredOpen = ref(false)

function describe(p: PassTypeRow) {
  const covers = p.covers === 'productions'
    ? t('box-office.passes.words.shows', { count: p.productionIds.length })
    : p.covers === 'season'
      ? t('box-office.passes.words.season', { season: data.value?.seasons.find(s => s.id === p.seasonId)?.name ?? '' })
      : t('box-office.passes.words.dates', { from: day(p.coversFrom ?? 0), until: day(p.coversUntil ?? 0) })
  return [
    covers,
    t(`box-office.passes.words.${p.perShow}`),
    p.uses !== null ? t('box-office.passes.words.uses', { count: p.uses }) : null,
    p.held ? t('box-office.passes.words.held', { count: p.held }) : null,
    p.unpaid ? t('box-office.passes.words.unpaid', { count: p.unpaid }) : null,
  ].filter(Boolean).join(' · ')
}
// A pass's prices sit at the row's end, as figures do.
const pricesOf = (p: PassTypeRow) => p.prices.filter(price => price.active).map(price => t('box-office.passes.words.price', { name: price.name, amount: money(price.amountMinor) })).join(', ')

const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
interface PassState { active?: boolean, onSale?: boolean }
const post = (id: string, body: PassState) => $api(`/api/box-office/pass-types/${encodeURIComponent(id)}/state`, { method: 'POST', body })
// Sets a pass's state, then says so with an Undo that sets it back.
async function setState(p: PassTypeRow, change: PassState, done: string) {
  refusal.value = null
  const back = Object.fromEntries(Object.entries(change).map(([k, on]) => [k, !on]))
  try {
    await post(p.id, change)
    await refresh()
    offer(done, async () => {
      await post(p.id, back)
      await refresh()
    })
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const setActive = (p: PassTypeRow, on: boolean) => setState(p, { active: on }, t(on ? 'box-office.passes.restored' : 'box-office.passes.retired', { name: p.name }))
const setOnSale = (p: PassTypeRow, on: boolean) => setState(p, { onSale: on }, t(on ? 'box-office.passes.on-sale' : 'box-office.passes.off-sale', { name: p.name }))
const holdersOf = ref<PassTypeRow | null>(null)
// A pass on a person's or an order's page links here with ?holders=<pass type>, to open its holders.
const route = useRoute()
watch(() => [route.query.holders, data.value] as const, ([wanted, listing]) => {
  const found = typeof wanted === 'string' ? listing?.rows.find(p => p.id === wanted) : undefined
  if (found) holdersOf.value = found
}, { immediate: true })
const actions = (p: PassTypeRow) => [[
  { label: t('box-office.passes.holders.open'), icon: 'i-lucide-users-round', onSelect: () => { holdersOf.value = p } },
  { label: t('box-office.passes.edit'), icon: 'i-lucide-pencil', to: `/console/box-office/passes/${encodeURIComponent(p.id)}` },
  ...(p.active
    ? [p.onSale
        ? { label: t('box-office.passes.take-off-sale'), icon: 'i-lucide-pause', onSelect: () => setOnSale(p, false) }
        : { label: t('box-office.passes.put-on-sale'), icon: 'i-lucide-play', onSelect: () => setOnSale(p, true) }]
    : []),
  p.active
    ? { label: t('box-office.passes.retire'), icon: 'i-lucide-archive', onSelect: () => setActive(p, false) }
    : { label: t('box-office.passes.restore'), icon: 'i-lucide-archive-restore', onSelect: () => setActive(p, true) },
]]
</script>

<template>
  <PageFrame
    :title="t('box-office.navigation.passes.label')"
    :description="t('box-office.passes.description')"
  >
    <template #primary>
      <UButton
        :label="t('box-office.passes.new')"
        icon="i-lucide-plus"
        to="/console/box-office/passes/new"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div class="space-y-4">
        <RefusalNotice :refusal="refusal" />
        <EmptyState
          v-if="!data?.rows.length"
          :title="t('box-office.passes.empty.title')"
          :description="t('box-office.passes.empty.description')"
          icon="i-lucide-id-card"
        />
        <RecordList
          v-if="active.length"
          :label="t('box-office.navigation.passes.label')"
        >
          <RecordListItem
            v-for="p in active"
            :key="p.id"
            :name="p.name"
            :description="describe(p)"
          >
            <span class="text-sm text-muted tabular-nums">{{ pricesOf(p) }}</span>
            <StatusBadge
              :tone="p.onSale ? 'success' : 'neutral'"
              :label="t(p.onSale ? 'box-office.passes.badge.on-sale' : 'box-office.passes.badge.off-sale')"
            />
            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-lucide-users-round"
              :label="t('box-office.passes.holders.button', { count: p.held })"
              @click="holdersOf = p"
            />
            <RowActions
              :items="actions(p)"
              :label="t('box-office.passes.actions', { name: p.name })"
            />
          </RecordListItem>
        </RecordList>
        <CollapsibleDivider
          v-model:open="retiredOpen"
          :label="t('box-office.passes.retired-heading')"
          :count="retired.length"
        >
          <RecordList :label="t('box-office.passes.retired-heading')">
            <RecordListItem
              v-for="p in retired"
              :key="p.id"
              :name="p.name"
              :description="describe(p)"
              muted
            >
              <span class="text-sm text-muted tabular-nums">{{ pricesOf(p) }}</span>
              <RowActions
                :items="actions(p)"
                :label="t('box-office.passes.actions', { name: p.name })"
              />
            </RecordListItem>
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>

    <BoxOfficePassHolders
      :pass="holdersOf"
      @close="holdersOf = null"
      @changed="refresh()"
    />
  </PageFrame>
</template>
