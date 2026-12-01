<!-- Screen 6: one entry. Its details, when it can and cannot play, what it needs from a space, and
     who is on it, and where it is placed or pencilled. -->
<script setup lang="ts">
definePageMeta({ layout: 'console' })

const { t } = useT()
const { range } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.entry))
const { data, status, error, refresh, addWindow, removeWindow, saveNeeds, saveCollections, savePeople } = await useEntryPage(() => id.value)
const entry = computed(() => data.value?.entry)
const editing = ref(false)

const TONES = { candidate: 'info', accepted: 'success', declined: 'neutral', withdrawn: 'neutral' } as const
const summary = computed(() => {
  const e = entry.value
  if (!e) return []
  return [
    { label: t('programme-planning.entry.kind.label'), value: t(`programme-planning.entry.kind.${e.kind}`) },
    { label: t('programme-planning.entry.minutes'), value: e.shape === 'drop-in' ? t('programme-planning.entry.shape.drop-in') : e.minutes ? t('programme-planning.entry.length', { count: e.minutes }) : t('programme-planning.entry.no-length') },
    { label: t('programme-planning.entry-page.get-in-out'), value: t('programme-planning.entry-page.get-in-out-value', { in: e.getInMinutes, out: e.getOutMinutes }) },
    { label: t('programme-planning.entry.wanted'), value: String(e.performancesWanted) },
    { label: t('programme-planning.entry-page.rights.label'), value: t(`programme-planning.entry-page.rights.${e.rightsStatus}`) },
  ]
})
const tabs = computed(() => [
  { id: 'details', label: t('programme-planning.entry-page.tab-details') },
  { id: 'placed', label: t('programme-planning.entry-page.tab-placed') },
])
const placedName = (p: { kind: string, state: string }) => {
  if (p.kind !== 'pencil') return t(`programme-planning.entry-page.performance.${p.state}`)
  return p.state === 'line-up' ? t('programme-planning.entry-page.pencil-line-up') : t('programme-planning.entry-page.pencil', { option: p.state.replace('option-', '') })
}

useSeoMeta({ title: () => entry.value?.title ?? t('programme-planning.entry-page.title') })
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageRecord
      v-if="entry && data"
      :title="entry.title"
      :status="{ label: t(`programme-planning.entry.state.${entry.state}`), tone: TONES[entry.state] }"
      :primary="data.may.manage ? { label: t('programme-planning.entry-page.edit'), icon: 'i-lucide-pencil' } : undefined"
      :summary="summary"
      record-type="programme-planning.entry"
      :record-id="entry.id"
      :tabs="tabs"
      :trail="[{ label: t('programme-planning.navigation.plans.label'), to: '/console/programme' }, { label: entry.seasonName, to: `/console/programme/${entry.seasonSlug}` }]"
      :checklist="false"
      @primary="editing = true"
    >
      <template #tab-details>
        <div class="space-y-4">
          <PageSection
            v-if="entry.staffNote"
            :title="t('programme-planning.entry-page.note')"
          >
            <p class="whitespace-pre-line text-sm">
              {{ entry.staffNote }}
            </p>
          </PageSection>
          <ProgrammePlanningEntryPeople
            :entry-id="entry.id"
            :people="data.people"
            :manage="data.may.manage"
            @save="savePeople"
          />
          <ProgrammePlanningEntryWindows
            :windows="data.windows"
            :manage="data.may.manage"
            @add="addWindow"
            @remove="removeWindow"
          />
          <PageSection
            v-if="data.choices.length"
            :title="t('programme-planning.entry-page.choices')"
          >
            <RecordList
              flush
              :label="t('programme-planning.entry-page.choices')"
            >
              <RecordListItem
                v-for="(c, i) in data.choices"
                :key="c.id"
                :name="c.label"
                :description="t('programme-planning.entry-page.choice', { rank: i + 1, space: c.space })"
                icon="i-lucide-calendar-range"
              />
            </RecordList>
          </PageSection>
          <ProgrammePlanningEntryNeeds
            :needs="data.needs"
            :options="data.needOptions"
            :manage="data.may.manage"
            @save="saveNeeds"
          />
          <ProgrammePlanningEntryCollections
            :collections="data.collections"
            :options="data.collectionOptions"
            :manage="data.may.manage"
            :production-id="entry.productionId"
            @save="saveCollections"
          />
        </div>
      </template>
      <template #tab-placed>
        <PageSection :title="t('programme-planning.entry-page.tab-placed')">
          <EmptyState
            v-if="!data.placed.length"
            :title="t('programme-planning.entry-page.none-placed')"
            :action="{ label: t('programme-planning.entry-page.open-board'), to: `/console/programme/${entry.seasonSlug}/board` }"
            icon="i-lucide-layout-dashboard"
          />
          <RecordList
            v-else
            :label="t('programme-planning.entry-page.tab-placed')"
          >
            <RecordListItem
              v-for="p in data.placed"
              :key="p.id"
              :name="range(p.startsAt, p.endsAt, 'dateTime')"
              :description="[p.space, placedName(p)].join(' · ')"
              :icon="p.kind === 'pencil' ? 'i-lucide-pencil' : 'i-lucide-calendar'"
            />
          </RecordList>
        </PageSection>
      </template>
    </PageRecord>
    <ProgrammePlanningEntryDetailsDialog
      v-if="entry"
      v-model:open="editing"
      :entry="entry"
      @changed="refresh()"
    />
  </DataBoundary>
</template>
