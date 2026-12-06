<script setup lang="ts">
// One season as a record page (UI-12): its dates and productions, then the tabs other modules add on
// core.season. Naming, dating and publishing a season happen on Seasons, which its Edit button opens.
type State = 'draft' | 'published' | 'archived'
interface Season { id: string, slug: string, name: string, startsOn: string, endsOn: string, summary: string | null, state: State, productions: number }
interface Row { id: string, title: string, state: 'draft' | 'published' | 'withdrawn' | 'cancelled', next: { startsAt: number, space: string } | null }

const { t } = useT()
const route = useRoute()
const dates = useDates()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<{ season: Season }>(() => `/api/core/seasons/${id.value}`, { key: `core:season:${id.value}` })
const season = computed(() => data.value?.season)
const { data: listed } = await useAPI<{ rows: Row[], total: number }>('/api/core/productions', { query: { seasonId: id, view: 'all', sort: 'dates', order: 'asc', size: 100 }, key: `core:season:${id.value}:productions`, default: () => ({ rows: [], total: 0 }) })
const productions = computed(() => listed.value?.rows ?? [])

const TONES = { draft: 'neutral', published: 'success', archived: 'info' } as const
const PRODUCTION_TONES = { draft: 'neutral', published: 'success', withdrawn: 'warning', cancelled: 'danger' } as const
const summary = computed(() => {
  const s = season.value
  if (!s) return []
  return [
    { label: t('core.season.facts.dates'), value: dates.range(s.startsOn, s.endsOn) },
    { label: t('core.season.facts.productions'), value: String(s.productions) },
  ]
})
const tabs = computed(() => [{ id: 'overview', label: t('core.season.tabs.overview') }])
const primary = computed(() => ({ label: t('core.seasons.edit-season'), to: `/console/programme/seasons?edit=${id.value}`, icon: 'i-lucide-pencil' }))
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageRecord
      v-if="season"
      :title="season.name"
      :status="{ label: t(`core.states.${season.state}`), tone: TONES[season.state] }"
      :primary="primary"
      :summary="summary"
      record-type="core.season"
      :record-id="season.id"
      :tabs="tabs"
      :trail="[{ label: t('core.seasons.seasons'), to: '/console/programme/seasons' }]"
    >
      <template #tab-overview>
        <div class="space-y-4">
          <PageSection
            v-if="season.summary"
            :title="t('core.season.about')"
          >
            <p>{{ season.summary }}</p>
          </PageSection>
          <PageSection
            :title="t('core.season.productions')"
            :description="productions.length ? undefined : t('core.season.no-productions')"
          >
            <RecordList
              v-if="productions.length"
              :label="t('core.season.productions')"
              flush
            >
              <RecordListItem
                v-for="p in productions"
                :key="p.id"
                :to="`/console/programme/productions/${p.id}`"
                :name="p.title"
                :description="p.next ? t('core.season.next', { when: dates.dateTime(p.next.startsAt) }) : t('core.productions.none-to-come')"
              >
                <StatusBadge
                  :tone="PRODUCTION_TONES[p.state]"
                  :label="t(`core.states.${p.state}`)"
                />
              </RecordListItem>
            </RecordList>
          </PageSection>
        </div>
      </template>
    </PageRecord>
  </DataBoundary>
</template>
