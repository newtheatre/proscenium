<!-- Stock (Bar specification, tab 2 "Stock"; tab 10): the things that are counted, with how much each
     location holds, and the locations themselves. Quantities are kept in base units (each, ml or g)
     and shown in the unit people count in. A level is never typed: it moves with sales, refunds and,
     later, deliveries, wastage, transfers and stocktakes. Stock never stops a sale, so a level may
     go below nought. A pack's size may be typed in litres or kilograms; each form says beside its
     fields what is missing, and a category is needed once there are categories, so every item is
     on some count by category. -->
<script setup lang="ts">
import type { AllergenAnswer, StockLocation, StockSetupItem, StockVenue } from '../../../../composables/useBarStockSetup'

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { offer } = useUndo()
const { data, status, error, refresh } = await useAPI<{ items: StockSetupItem[], locations: StockLocation[], currency: string, categories: { id: string, name: string }[], venues: StockVenue[], canAllergens: boolean, allergens: Record<string, AllergenAnswer> }>('/api/bar/stock', { key: 'bar:stock' })
const { placeItems, placeName, describeItem } = useBarStockSetup(() => data.value?.venues ?? [], () => (data.value?.canAllergens ? data.value.allergens : null))

// The home card for labels not checked opens this page with ?allergens=unchecked.
const route = useRoute()
const uncheckedOnly = computed(() => route.query.allergens === 'unchecked' && !!data.value?.canAllergens)
const query = ref('')
const searching = ref(false)
const showRetiredItems = ref(false)
const showRetiredLocations = ref(false)
const shownItems = computed(() => (data.value?.items ?? []).filter(i => (!uncheckedOnly.value || !data.value?.allergens[i.id]?.checked) && i.name.toLowerCase().includes(query.value.trim().toLowerCase())))
const currentItems = computed(() => shownItems.value.filter(i => i.active))
const retiredItems = computed(() => shownItems.value.filter(i => !i.active))
const currentLocations = computed(() => (data.value?.locations ?? []).filter(l => l.active))
const retiredLocations = computed(() => (data.value?.locations ?? []).filter(l => !l.active))

// The windows: an item, a location, and an item's label.
const itemTarget = ref<{ item?: StockSetupItem } | null>(null)
const locationTarget = ref<{ location?: StockLocation } | null>(null)
const checking = ref<{ title: string, endpoint: string, contains: string[], mayContain: string[] } | null>(null)
function checkLabel(i: StockSetupItem) {
  const a = data.value?.allergens[i.id]
  checking.value = { title: t('bar.screens.choices.allergens-of', { name: i.name }), endpoint: `/api/bar/stock/items/${i.id}/allergens`, contains: a?.contains ?? [], mayContain: a?.mayContain ?? [] }
}

// Retiring or bringing back an item or a location offers Undo.
async function setActive(path: string, name: string, active: boolean) {
  try {
    await $api(path, { method: 'PATCH', body: { active } })
    await refresh()
    offer(active ? t('bar.screens.stock.restored', { name }) : t('bar.screens.stock.retired', { name }), async () => {
      await $api(path, { method: 'PATCH', body: { active: !active } })
      await refresh()
    })
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, description: toRefusal(e).remedy, color: 'error' })
  }
}
</script>

<template>
  <PageFrame :title="t('bar.navigation.stock.label')">
    <template #primary>
      <div class="flex items-center gap-2">
        <SearchToggle
          v-model="query"
          v-model:open="searching"
          :label="t('bar.screens.stock.search')"
        />
        <UButton
          icon="i-lucide-plus"
          :label="t('bar.screens.stock.new-item')"
          :ui="{ label: searching ? 'max-sm:sr-only' : '' }"
          @click="itemTarget = {}"
        />
      </div>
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
        <EmptyState
          v-if="!data.items.length"
          icon="i-lucide-package"
          :title="t('bar.screens.stock.empty-title')"
          :description="t('bar.screens.stock.empty')"
          :action="{ label: t('bar.screens.stock.new-item'), icon: 'i-lucide-plus', onClick: () => { itemTarget = {} } }"
        />
        <PageSection
          v-else
          :title="t('bar.screens.stock.items')"
          :description="t('bar.screens.stock.items-help')"
        >
          <UAlert
            v-if="uncheckedOnly"
            color="neutral"
            variant="subtle"
            icon="i-lucide-filter"
            :title="t('bar.screens.stock.unchecked-only')"
            :actions="[{ label: t('bar.screens.stock.show-all'), to: '/admin/modules/bar/stock', color: 'neutral', variant: 'outline' }]"
            class="mb-3"
          />
          <div class="space-y-4">
            <p
              v-if="!shownItems.length"
              class="text-sm text-muted"
            >
              {{ query.trim() ? t('bar.screens.stock.no-match') : t('bar.screens.stock.all-checked') }}
            </p>
            <RecordList
              v-if="currentItems.length"
              :label="t('bar.screens.stock.items')"
            >
              <BarStockItemRow
                v-for="i in currentItems"
                :key="i.id"
                :item="i"
                :description="describeItem(i)"
                :can-allergens="data.canAllergens"
                @edit="itemTarget = { item: i }"
                @check="checkLabel(i)"
                @active="active => setActive(`/api/bar/stock/items/${i.id}`, i.name, active)"
              />
            </RecordList>
            <CollapsibleDivider
              :open="showRetiredItems || !!query.trim()"
              :label="t('bar.screens.stock.retired-items')"
              :count="retiredItems.length"
              @update:open="v => showRetiredItems = v"
            >
              <RecordList :label="t('bar.screens.stock.retired-items')">
                <BarStockItemRow
                  v-for="i in retiredItems"
                  :key="i.id"
                  :item="i"
                  :description="describeItem(i)"
                  :can-allergens="data.canAllergens"
                  muted
                  @edit="itemTarget = { item: i }"
                  @check="checkLabel(i)"
                  @active="active => setActive(`/api/bar/stock/items/${i.id}`, i.name, active)"
                />
              </RecordList>
            </CollapsibleDivider>
          </div>
        </PageSection>

        <PageSection
          :title="t('bar.screens.stock.locations')"
          :description="t('bar.screens.stock.locations-help')"
        >
          <template #actions>
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-plus"
              :label="t('bar.screens.stock.new-location')"
              @click="locationTarget = {}"
            />
          </template>
          <p
            v-if="!data.locations.length"
            class="text-sm text-muted"
          >
            {{ t('bar.screens.stock.no-locations') }}
          </p>
          <div
            v-else
            class="space-y-4"
          >
            <RecordList
              v-if="currentLocations.length"
              :label="t('bar.screens.stock.locations')"
            >
              <BarStockLocationRow
                v-for="l in currentLocations"
                :key="l.id"
                :location="l"
                :place="placeName(l)"
                @edit="locationTarget = { location: l }"
                @active="active => setActive(`/api/bar/stock/locations/${l.id}`, l.name, active)"
              />
            </RecordList>
            <CollapsibleDivider
              :open="showRetiredLocations"
              :label="t('bar.screens.stock.retired-locations')"
              :count="retiredLocations.length"
              @update:open="v => showRetiredLocations = v"
            >
              <RecordList :label="t('bar.screens.stock.retired-locations')">
                <BarStockLocationRow
                  v-for="l in retiredLocations"
                  :key="l.id"
                  :location="l"
                  :place="placeName(l)"
                  muted
                  @edit="locationTarget = { location: l }"
                  @active="active => setActive(`/api/bar/stock/locations/${l.id}`, l.name, active)"
                />
              </RecordList>
            </CollapsibleDivider>
          </div>
        </PageSection>
      </div>
    </DataBoundary>

    <BarStockItemEdit
      v-model:target="itemTarget"
      :categories="data?.categories ?? []"
      :refresh="refresh"
    />
    <BarStockLocationEdit
      v-model:target="locationTarget"
      :place-items="placeItems"
      :refresh="refresh"
    />
    <BarAllergenDialog
      :target="checking"
      :help="t('bar.screens.stock.allergens-help')"
      @close="checking = null"
      @saved="checking = null; refresh()"
    />
  </PageFrame>
</template>
