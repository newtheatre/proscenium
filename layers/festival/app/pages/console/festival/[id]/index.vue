<!-- A festival (C2): its life cycle as the primary action, then its days, timetable columns, opening,
     words, visitor information and map, each section saved on its own with a quiet Save, so the life
     cycle stays the one primary. A previewer reads it unchanged. -->
<script setup lang="ts">
import type { FestivalView } from '../../../../../shared/festival'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { span, dateTime } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<FestivalView>(() => `/api/festival/festivals/${id.value}`, { key: `festival:festival:${id.value}` })
const { primary, run, removable, remove } = useFestivalMoves(data, refresh)
const readOnly = computed(() => !data.value?.may.manage || data.value.state === 'archived')

const status_ = computed(() => {
  const f = data.value
  if (!f) return undefined
  if (f.state === 'announced' && f.running) return { label: t('festival.state.running'), tone: 'success' as const }
  if (f.state === 'announced' && f.over) return { label: t('festival.state.over'), tone: 'neutral' as const }
  return { label: t(`festival.state.${f.state}`), tone: f.state === 'announced' ? 'success' as const : 'neutral' as const }
})

const summary = computed(() => {
  const f = data.value
  if (!f) return []
  const shown = f.columns.filter(c => c.saved && c.shown).length
  return [
    { label: t('festival.facts.season'), value: span(f.season.startsOn, f.season.endsOn) },
    { label: t('festival.facts.days'), value: String(f.days.length) },
    { label: t('festival.facts.columns'), value: String(shown) },
    { label: t('festival.facts.opens'), value: t(`festival.opens.${f.opens}`) },
    { label: t('festival.facts.announced'), value: f.announcedAt ? dateTime(f.announcedAt) : t('festival.facts.not-announced') },
  ]
})

const actions = computed(() => {
  if (!data.value) return []
  const links = [
    { label: t(data.value.state === 'announced' ? 'festival.links.public' : 'festival.links.preview'), icon: 'i-lucide-external-link', to: `/festival/${data.value.season.slug}`, target: '_blank' },
    ...data.value.running && data.value.may.control ? [{ label: t('festival.links.control'), icon: 'i-lucide-monitor', to: '/live/festival' }] : [],
    { label: t('festival.links.board'), icon: 'i-lucide-layout-dashboard', to: `/console/programme/${data.value.season.slug}` },
    ...data.value.may.sheets ? [{ label: t('festival.links.sheets'), icon: 'i-lucide-clipboard-list', to: `/console/festival/${data.value.id}/sheets` }] : [],
    ...data.value.may.attendance ? [{ label: t('festival.links.attendance'), icon: 'i-lucide-users', to: `/console/festival/${data.value.id}/attendance` }] : [],
  ]
  return removable.value ? [links, [{ label: t('festival.remove.button'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: remove }]] : [links]
})

useSeoMeta({ title: () => data.value?.season.name ?? t('festival.navigation.festivals.label') })
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageRecord
      v-if="data"
      :title="data.season.name"
      :status="status_"
      :primary="primary"
      :actions="actions"
      :summary="summary"
      record-type="festival.festival"
      :record-id="data.id"
      :tabs="[{ id: 'festival', label: t('festival.tabs.festival') }]"
      :trail="[{ label: t('festival.navigation.festivals.label'), to: '/console/festival' }]"
      @primary="run"
    >
      <template #tab-festival>
        <div class="space-y-8">
          <PageSection
            :title="t('festival.days.title')"
            :description="t('festival.days.description')"
          >
            <FestivalDaysForm
              :festival="data"
              :disabled="readOnly"
              @saved="refresh()"
            />
          </PageSection>
          <PageSection
            :title="t('festival.columns.title')"
            :description="t('festival.columns.description')"
          >
            <FestivalColumnsForm
              :festival="data"
              :disabled="readOnly"
              @saved="refresh()"
            />
          </PageSection>
          <PageSection
            v-for="part in (['opening', 'wording', 'visitors'] as const)"
            :key="part"
            :title="t(`festival.${part}.title`)"
            :description="t(`festival.${part}.description`)"
          >
            <FestivalDetailsForm
              :festival="data"
              :part="part"
              :disabled="readOnly"
              @saved="refresh()"
            />
          </PageSection>
          <PageSection
            :title="t('festival.map.title')"
            :description="t('festival.map.description')"
          >
            <FestivalMapForm
              :festival="data"
              :disabled="readOnly"
              @saved="refresh()"
            />
          </PageSection>
        </div>
      </template>
    </PageRecord>
  </DataBoundary>
</template>
