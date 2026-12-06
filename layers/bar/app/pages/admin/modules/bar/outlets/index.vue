<!-- Outlets (S13), with the price lists they sell from as a section below: the places that sell, such
     as the foyer bar, each opening its own page. One outlet at most is the box office desk. An outlet
     that has sold is retired, not deleted; retired ones sit below a divider. -->
<script setup lang="ts">
import type { BarOutlet, BarOutlets } from '../../../../../composables/useBarOutlet'

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { offer } = useUndo()
// The tab is for whoever sets up outlets or prices: each sees the part they may change.
const { data: may } = await useAPI<{ setup: { outlets: boolean, prices: boolean } }>('/api/bar/may', { key: 'bar:may' })
const { data, status, error, refresh } = await useAPI<BarOutlets>('/api/bar/outlets', { key: 'bar:outlets', immediate: !!may.value?.setup.outlets })
const { describe } = useBarOutletWords(() => data.value ?? null)
const NEW = '/admin/modules/bar/outlets/new'
const pageOf = (o: BarOutlet) => `/admin/modules/bar/outlets/${o.id}`

const actionsFor = (o: BarOutlet) => [
  o.active
    ? { label: t('bar.screens.outlets.retire'), icon: 'i-lucide-archive', onSelect: () => setActive(o, false) }
    : { label: t('bar.screens.outlets.restore'), icon: 'i-lucide-archive-restore', onSelect: () => setActive(o, true) },
]

const query = ref('')
const searching = ref(false)
const showRetired = ref(false)
const shown = computed(() => (data.value?.outlets ?? []).filter(o => o.name.toLowerCase().includes(query.value.trim().toLowerCase())))
const current = computed(() => shown.value.filter(o => o.active))
const retired = computed(() => shown.value.filter(o => !o.active))

async function setActive(o: BarOutlet, active: boolean) {
  try {
    await $api(`/api/bar/outlets/${o.id}` as string, { method: 'PATCH', body: { active } })
    await refresh()
    offer(active ? t('bar.screens.outlets.restored', { name: o.name }) : t('bar.screens.outlets.retired', { name: o.name }), async () => {
      await $api(`/api/bar/outlets/${o.id}` as string, { method: 'PATCH', body: { active: !active } })
      await refresh()
    })
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, description: toRefusal(e).remedy, color: 'error' })
  }
}
</script>

<template>
  <PageFrame :title="t('bar.navigation.outlets.label')">
    <template
      v-if="may?.setup.outlets"
      #primary
    >
      <div class="flex items-center gap-2">
        <SearchToggle
          v-model="query"
          v-model:open="searching"
          :label="t('bar.screens.outlets.search')"
        />
        <UButton
          icon="i-lucide-plus"
          :label="t('bar.screens.outlets.new')"
          :ui="{ label: searching ? 'max-sm:sr-only' : '' }"
          :to="NEW"
        />
      </div>
    </template>
    <DataBoundary
      v-if="may?.setup.outlets"
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template v-if="data">
        <EmptyState
          v-if="!data.outlets.length"
          icon="i-lucide-store"
          :title="t('bar.screens.outlets.empty-title')"
          :description="t('bar.screens.outlets.empty')"
          :action="{ label: t('bar.screens.outlets.new'), icon: 'i-lucide-plus', to: NEW }"
        />
        <div
          v-else
          class="space-y-4"
        >
          <p
            v-if="!shown.length"
            class="text-sm text-muted"
          >
            {{ t('bar.screens.outlets.no-match') }}
          </p>
          <RecordList
            v-if="current.length"
            :label="t('bar.navigation.outlets.label')"
          >
            <BarOutletListItem
              v-for="o in current"
              :key="o.id"
              :to="pageOf(o)"
              :name="o.name"
              :description="describe(o)"
              :items="actionsFor(o)"
            />
          </RecordList>
          <CollapsibleDivider
            :open="showRetired || !!query.trim()"
            :label="t('bar.screens.outlets.retired-list')"
            :count="retired.length"
            @update:open="v => showRetired = v"
          >
            <RecordList :label="t('bar.screens.outlets.retired-list')">
              <BarOutletListItem
                v-for="o in retired"
                :key="o.id"
                :to="pageOf(o)"
                :name="o.name"
                :description="describe(o)"
                :items="actionsFor(o)"
                muted
              />
            </RecordList>
          </CollapsibleDivider>
        </div>
      </template>
    </DataBoundary>

    <BarPriceLists
      v-if="may?.setup.prices"
      @changed="may?.setup.outlets && refresh()"
    />
  </PageFrame>
</template>
