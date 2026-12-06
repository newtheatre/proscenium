<!-- The Figures catalogue (REP-17): every figure this person may read, under the module that owns
     it, with what it counts, its unit, how its totals work and what it breaks down by. -->
<script setup lang="ts">
definePageMeta({ layout: 'console' })

interface Figure { id: string, module: string, label: string, unit: string, combine: string, by: string[], filters?: string[], ratio?: boolean }

const { t } = useT()
const { keyName } = useReportWords()
const { nameOf } = useModuleWords()
const { language } = useDates()
const { data, status, error, refresh } = await useAPI<{ figures: Figure[], people: Figure[], keys: Record<string, string> }>('/api/reports/catalogue', { key: 'reports:catalogue' })
// Someone who may make reports goes from a figure straight to a report of it, with its figures read live.
const { data: reports } = await useAPI<{ mayCreate: boolean }>('/api/reports/definitions', { key: 'reports:definitions' })

const route = useRoute()
const router = useRouter()
// The words searched for live in the address, so back, refresh and a shared link keep them.
const search = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: (q: string) => void router.replace({ query: { ...route.query, q: q || undefined } }),
})
const searching = ref(!!search.value)
const all = computed(() => [
  ...(data.value?.figures ?? []).map(f => ({ ...f, perPerson: false })),
  ...(data.value?.people ?? []).map(f => ({ ...f, perPerson: true })),
])
const keys = (list: string[]) => list.map(k => keyName(k, data.value?.keys).toLocaleLowerCase(language.value)).join(', ')
const facts = (f: Figure & { perPerson: boolean }) => [
  t(`reports.figures.units.${f.unit}`),
  t(f.ratio ? 'reports.figures.combine.ratio' : `reports.figures.combine.${f.combine}`),
  f.by.length ? t('reports.figures.by', { keys: keys(f.by) }) : t('reports.figures.by-none'),
  f.filters?.length ? t('reports.figures.filters', { keys: keys(f.filters) }) : null,
  f.perPerson ? t('reports.figures.per-person') : null,
].filter(Boolean).join(' · ')
const matching = computed(() => {
  const words = search.value.trim().toLowerCase()
  return all.value.filter(f => !words || `${t(f.label)} ${t(`${f.label}.help`)}`.toLowerCase().includes(words))
})
const modules = computed(() => {
  const groups = new Map<string, typeof matching.value>()
  for (const f of matching.value) groups.set(f.module, [...(groups.get(f.module) ?? []), f])
  return [...groups].map(([id, figures]) => ({ id, name: nameOf(id), figures: figures.sort((a, b) => t(a.label).localeCompare(t(b.label))) }))
    .sort((a, b) => a.name.localeCompare(b.name))
})
</script>

<template>
  <PageFrame
    :title="t('reports.figures.title')"
    :description="t('reports.figures.description')"
    :trail="[{ label: t('reports.title'), to: '/console/reports' }]"
    width="reading"
  >
    <template #primary>
      <SearchToggle
        v-if="all.length"
        v-model="search"
        v-model:open="searching"
        :label="t('reports.figures.search')"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!all.length"
        :title="t('reports.figures.empty')"
        :description="t('reports.figures.empty-description')"
        icon="i-lucide-sigma"
      />
      <!-- A list with nothing to focus: the region takes focus so the keyboard can scroll it. -->
      <div
        v-else
        role="region"
        :aria-label="t('reports.figures.title')"
        tabindex="0"
        class="space-y-6 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
      >
        <EmptyState
          v-if="!matching.length"
          :title="t('reports.figures.no-match', { search: search.trim() })"
          icon="i-lucide-search-x"
          :action="{ label: t('reports.clear-search'), color: 'neutral', variant: 'outline', onClick: () => { search = '' } }"
        />
        <PageSection
          v-for="m in modules"
          :key="m.id"
          :title="m.name"
        >
          <RecordList
            :label="m.name"
            flush
          >
            <RecordListItem
              v-for="f in m.figures"
              :key="`${f.perPerson}:${f.id}`"
              :name="t(f.label)"
              :description="t(`${f.label}.help`)"
              align="start"
            >
              <template #below>
                <p class="text-xs text-muted">
                  {{ facts(f) }}
                </p>
              </template>
              <UButton
                v-if="reports?.mayCreate && !f.perPerson"
                :to="`/console/reports/new?figure=${encodeURIComponent(f.id)}`"
                :label="t('reports.figures.use')"
                :aria-label="t('reports.figures.use-named', { figure: t(f.label) })"
                icon="i-lucide-table-properties"
                color="neutral"
                variant="ghost"
                size="sm"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
