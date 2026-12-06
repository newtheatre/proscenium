<!-- Entries (screen 5): a plan's entries as a list, filtered by state, kind, where each came from,
     whether it still wants placing, warnings and collection. A row opens the entry; its menu, or a right-click, decides it. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { entriesList } from '../../../../../shared/lists'
import { stageTone, type EntryKind, type EntryState } from '../../../../../shared/plans'

definePageMeta({ layout: 'console' })

interface Row { id: string, title: string, state: EntryState, stage: string | null, stageKind: string | null, kind: EntryKind, source: string, wanted: number, placed: number, added: number }
interface Page { season: { id: string, slug: string, name: string }, plan: { id: string, version: number, state: string } | null, may: { viewEntries: boolean, manageEntries: boolean } }

const { t } = useT()
const route = useRoute()
const key = computed(() => String(route.params.season))
const { data: page, status, error, refresh } = await useAPI<Page>(() => `/api/programme-planning/seasons/${encodeURIComponent(key.value)}`, { key: `programme-planning:season:${key.value}` })
const plan = computed(() => page.value?.plan ?? null)
const listRoute = computed(() => `/api/programme-planning/plans/${plan.value?.id}/entries/list`)
const { data: collections } = await useAPI<{ collections: { value: string, label: string }[] }>(() => `/api/programme-planning/plans/${plan.value?.id}/collections`, {
  key: `programme-planning:collections:${key.value}`,
  immediate: !!plan.value && !!page.value?.may.viewEntries,
})
const reload = () => Promise.all([refresh(), refreshNuxtData(`core:list:${listRoute.value}`)])
const { decide } = usePlanBoard(() => plan.value?.id, () => plan.value?.version, reload)

const TONES = { candidate: 'info', accepted: 'success', declined: 'neutral', withdrawn: 'neutral' } as const
const words = (group: string, options: readonly { value: string }[]) => options.map(o => ({ value: o.value, label: t(`programme-planning.${group}.${o.value}`) }))
const f = entriesList.filters
const list = computed(() => ({
  ...entriesList,
  filters: {
    state: { ...f.state, label: t('programme-planning.entries.column.state'), options: words('entry.state', f.state.options) },
    source: { ...f.source, label: t('programme-planning.entries.column.source'), options: words('entry.source', f.source.options) },
    kind: { ...f.kind, label: t('programme-planning.entries.column.kind'), options: words('entry.kind', f.kind.options) },
    placed: { ...f.placed, label: t('programme-planning.entries.column.placed'), options: words('entries.placed', f.placed.options) },
    warnings: { ...f.warnings, label: t('programme-planning.entries.filter.warnings') },
    waiting: { ...f.waiting, label: t('programme-planning.entries.filter.waiting') },
    collection: { ...f.collection, label: t('programme-planning.entries.filter.collection'), options: collections.value?.collections ?? [] },
  },
  sorts: Object.fromEntries(Object.entries(entriesList.sorts).map(([k, s]) => [k, { ...s, label: t(`programme-planning.entries.column.${k}`) }])),
  columns: Object.fromEntries(Object.entries(entriesList.columns).map(([k, c]) => [k, { ...c, label: t(`programme-planning.entries.column.${k}`) }])),
  views: Object.fromEntries(Object.entries(entriesList.views).map(([k, v]) => [k, { ...v, label: t(`programme-planning.entries.view.${k}`) }])),
}))

function rowActions(row: Row): DropdownMenuItem[] {
  const opening = { label: t('programme-planning.entry-page.open'), icon: 'i-lucide-file-text', to: `/console/programme/entries/${row.id}` }
  if (!page.value?.may.manageEntries || plan.value?.state === 'closed') return [opening]
  const withdraw = { label: t('programme-planning.decide.withdraw'), icon: 'i-lucide-undo-2', onSelect: () => decide(row, 'withdraw') }
  if (row.state === 'accepted') return [opening, withdraw]
  if (row.state !== 'candidate') return [opening]
  return [
    opening,
    { label: t('programme-planning.decide.accept'), icon: 'i-lucide-circle-check', onSelect: () => decide(row, 'accept') },
    { label: t('programme-planning.decide.decline'), icon: 'i-lucide-circle-x', onSelect: () => decide(row, 'decline') },
    withdraw,
  ]
}

useSeoMeta({ title: () => t('programme-planning.entries.title') })
</script>

<template>
  <DataBoundary
    :data="page"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageList
      v-if="plan && page?.may.viewEntries"
      :title="t('programme-planning.entries.title')"
      :description="t('programme-planning.entries.description')"
      :trail="[{ label: t('programme-planning.navigation.plans.label'), to: '/console/programme' }, { label: page.season.name, to: `/console/programme/${page.season.slug}` }]"
      :route="listRoute"
      :list="list"
      :row-label="(row: Row) => row.title"
      :row-to="(row: Row) => `/console/programme/entries/${row.id}`"
      :row-actions="rowActions"
      :empty="{ title: t('programme-planning.entries.empty.title'), description: t('programme-planning.entries.empty.description'), icon: 'i-lucide-inbox' }"
    >
      <template #cell-state="{ row }">
        <StatusBadge
          :tone="TONES[row.state as EntryState]"
          :label="t(`programme-planning.entry.state.${row.state}`)"
        />
      </template>
      <template #cell-stage="{ row }">
        <StatusBadge
          v-if="row.state === 'candidate' && row.stage"
          :tone="stageTone(row.stageKind)"
          :label="row.stage"
        />
      </template>
      <template #cell-kind="{ row }">
        {{ t(`programme-planning.entry.kind.${row.kind}`) }}
      </template>
      <template #cell-source="{ row }">
        {{ t(`programme-planning.entry.source.${row.source}`) }}
      </template>
      <template #cell-placed="{ row }">
        {{ t('programme-planning.plans.placed', { placed: row.placed, wanted: row.wanted }) }}
      </template>
    </PageList>
    <PageFrame
      v-else-if="page"
      :title="t('programme-planning.entries.title')"
      :trail="[{ label: t('programme-planning.navigation.plans.label'), to: '/console/programme' }, { label: page.season.name, to: `/console/programme/${page.season.slug}` }]"
    >
      <EmptyState
        :title="t('programme-planning.plan.none.title')"
        :description="t('programme-planning.plan.none.description', { season: page.season.name })"
        icon="i-lucide-layout-dashboard"
      />
    </PageFrame>
  </DataBoundary>
</template>
