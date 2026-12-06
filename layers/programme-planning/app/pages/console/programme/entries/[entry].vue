<!-- Screen 6: one entry. The proposal as it was sent, its details, when it can and cannot play, what it
     needs from a space, who is on it, and where it is placed or pencilled. A candidate is decided here:
     Accept leads, Decline and Withdraw sit in the menu; an accepted one opens its production. -->
<script setup lang="ts">
import type { Decision } from '../../../../composables/usePlanBoard'
import { stageTone } from '../../../../../shared/plans'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { range } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.entry))
const { data, status, error, refresh, addWindow, removeWindow, saveNeeds, saveCollections, savePeople } = await useEntryPage(() => id.value)
const entry = computed(() => data.value?.entry)
const editing = ref(false)
const { decide } = usePlanBoard(() => entry.value?.planId, () => data.value?.plan.version, refresh)
const decideOn = (decision: Decision) => decide({ id: entry.value!.id, title: entry.value!.title }, decision)
const candidate = computed(() => entry.value?.state === 'candidate')
const deciding = computed(() => !!data.value?.may.decide && candidate.value)
// The likeliest next step: decide a candidate, open an accepted entry's production, else edit.
const primary = computed(() => {
  const e = entry.value
  if (!e || !data.value) return undefined
  if (deciding.value) return { label: t('programme-planning.decide.accept'), icon: 'i-lucide-circle-check' }
  if (e.productionId) return { label: t('programme-planning.entry-page.open-production'), icon: 'i-lucide-drama', to: `/console/programme/productions/${e.productionId}` }
  return data.value.may.manage ? { label: t('programme-planning.entry-page.edit'), icon: 'i-lucide-pencil' } : undefined
})
const menu = computed(() => {
  const e = entry.value
  if (!e || !data.value) return []
  const edit = data.value.may.manage && primary.value?.icon !== 'i-lucide-pencil' ? [{ label: t('programme-planning.entry-page.edit'), icon: 'i-lucide-pencil', onSelect: () => { editing.value = true } }] : []
  const board = [{ label: t('programme-planning.entry-page.open-board'), icon: 'i-lucide-layout-dashboard', to: `/console/programme/${e.seasonSlug}/board` }]
  const decline = deciding.value ? [{ label: t('programme-planning.decide.decline'), icon: 'i-lucide-circle-x', onSelect: () => decideOn('decline') }] : []
  const withdraw = data.value.may.decide && (candidate.value || e.state === 'accepted') ? [{ label: t('programme-planning.decide.withdraw'), icon: 'i-lucide-undo-2', color: 'error' as const, onSelect: () => decideOn('withdraw') }] : []
  return [[...edit, ...board], [...decline, ...withdraw]].filter(g => g.length)
})
function onPrimary() {
  if (deciding.value) void decideOn('accept')
  else editing.value = true
}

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
    ...(e.applicantName ? [{ label: t('programme-planning.entry-page.applicant'), value: e.applicantName }] : []),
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
      :secondary="candidate && entry.stageName ? { label: entry.stageName, tone: stageTone(entry.stageKind) } : undefined"
      :primary="primary"
      :actions="menu"
      :summary="summary"
      record-type="programme-planning.entry"
      :record-id="entry.id"
      :tabs="tabs"
      :trail="[{ label: t('programme-planning.navigation.plans.label'), to: '/console/programme' }, { label: entry.seasonName, to: `/console/programme/${entry.seasonSlug}` }]"
      :checklist="false"
      @primary="onPrimary"
    >
      <template #tab-details>
        <div class="space-y-4">
          <ProgrammePlanningEntryProposal
            :entry-id="entry.id"
            :applicant="entry.applicantName"
          />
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
            flush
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
