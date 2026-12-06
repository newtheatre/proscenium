<!-- The board (screen 3, PP-03): one operating day at a time, spaces across and time down, with the
     tray beside it; or the Season view (screen 4), spaces against every day with the offered slots. The days come fourteen at a time in one read; the tabs pick a day within them and
     Earlier and Later move to the next fourteen. Entries are decided from the tray and dragged onto a
     space, or placed from their menu; a draft placement is dragged, or moved and removed from the
     day's list (PP-04, PP-07). Warnings opens the side panel of every warning over the days read. Publish opens
     the review (PP-06). Someone else's change reads the board again (P8). -->
<script setup lang="ts">
import { DragDropProvider, PointerSensor } from '@dnd-kit/vue'
import type { BoardAnswer, PlaceTarget, TrayEntry as Entry } from '../../../../../shared/board'
import type { Joining, Weighing } from '../../../../composables/useBoardMenus'

definePageMeta({ layout: 'console' })

interface Page { season: { id: string, slug: string, name: string }, plan: { id: string } | null, may: { manage: boolean, publish: boolean, viewEntries: boolean, manageEntries: boolean } }

const { t } = useT()
const { dayBrief, dayLong } = useDates()
const route = useRoute()
const router = useRouter()
const key = computed(() => String(route.params.season))
const asked = computed(() => typeof route.query.day === 'string' ? route.query.day : undefined)

const { data: page, status: pageStatus, error: pageError, refresh: refreshPage } = await useAPI<Page>(() => `/api/programme-planning/seasons/${encodeURIComponent(key.value)}`, { key: `programme-planning:season:${key.value}` })
const planId = computed(() => page.value?.plan?.id)
const { data: board, status, error, refresh } = await useAPI<BoardAnswer>(() => `/api/programme-planning/plans/${planId.value}/board`, {
  key: `programme-planning:board:${key.value}:${asked.value ?? ''}`,
  query: computed(() => asked.value ? { day: asked.value } : {}),
  immediate: !!planId.value,
})
const { data: listed, refresh: refreshEntries } = await useAPI<{ entries: Entry[] }>(() => `/api/programme-planning/plans/${planId.value}/entries`, {
  key: `programme-planning:entries:${key.value}`,
  immediate: !!planId.value && !!page.value?.may.viewEntries,
})
const tray = computed(() => (listed.value?.entries ?? []).filter(e => e.inTray))
const { view, views, showView, season, seasonStatus, seasonError, refreshSeason, slots, refreshSlots, slotting, slotEntry, toSlot } = await useSeasonView(() => planId.value, key)

const day = computed(() => {
  const days = board.value?.days ?? []
  return days.find(d => d.day === asked.value) ?? days[0] ?? null
})
const tabs = computed(() => (board.value?.days ?? []).map(d => ({ value: d.day, label: d.label ? `${d.label}, ${dayBrief(d.day)}` : dayBrief(d.day) })))
const go = (to: string | null) => { if (to) router.push({ query: { ...route.query, day: to } }) }

const reload = () => Promise.all([refresh(), refreshEntries(), refreshSeason(), refreshSlots()])
const writes = usePlanBoard(() => planId.value, () => board.value?.plan.version, reload)
useBoardLive(() => planId.value, reload)
const { placed: placedToday, words: placedWords, targetOf, hostsFor } = usePlacedToday(() => board.value, () => day.value, () => tray.value)
const { onDragEnd } = useBoardDrag(() => day.value, targetOf, writes, (e, host) => {
  if (hostsFor(e.id).some(h => h.value === host)) joining.value = { ...e, host }
})
const sensors = [PointerSensor]
// A drop-in needs no running time: it takes the day's opening hours (PP-19).
const draggable = (e: Entry) => !!page.value?.may.manage && (!!e.minutes || e.shape === 'drop-in')
const placing = ref(false)
const publishing = ref(false)
const target = ref<PlaceTarget | null>(null)
const startOf = computed(() => day.value ? day.value.start : 0)
function open(to: PlaceTarget) {
  target.value = to
  placing.value = true
}
const joining = ref<Joining | null>(null)
const joiningOpen = computed({ get: () => !!joining.value, set: (v) => { if (!v) joining.value = null } })
const weighing = ref<Weighing | null>(null)
const { entryActions, placedActions, acknowledging } = useBoardMenus({
  may: () => page.value?.may,
  hasSlots: () => slots.value.length > 0,
  writes,
  place: open,
  toSlot,
  join: (e) => { joining.value = e },
  weigh: (w) => { weighing.value = w },
})
const { rows: warningRows, groups: warningGroups, asking } = useBoardWarnings(() => board.value)
const warningsOpen = ref(false)
const acknowledgingOpen = computed({ get: () => !!weighing.value, set: (v) => { if (!v) weighing.value = null } })

const describe = (e: Entry) => [
  t(`programme-planning.entry.state.${e.state}`),
  e.shape === 'drop-in' ? t('programme-planning.entry.shape.drop-in') : e.minutes ? t('programme-planning.entry.length', { count: e.minutes }) : t('programme-planning.entry.no-length'),
  t('programme-planning.plans.placed', { placed: e.placed, wanted: e.performancesWanted }),
].join(' · ')

useSeoMeta({ title: () => t('programme-planning.board.title-for', { season: page.value?.season.name ?? '' }) })
</script>

<template>
  <PageFrame
    :title="t('programme-planning.board.title')"
    width="full"
    :trail="[
      { label: t('programme-planning.navigation.plans.label'), to: '/console/programme' },
      ...(page ? [{ label: page.season.name, to: `/console/programme/${page.season.slug}` }] : []),
    ]"
  >
    <template
      v-if="page?.may.publish && planId"
      #primary
    >
      <PageActions
        :actions="[{ label: t('programme-planning.publish.open'), icon: 'i-lucide-calendar-check', onSelect: () => { publishing = true } }]"
      />
    </template>
    <DataBoundary
      :data="page"
      :status="pageStatus"
      :error="pageError"
      @retry="refreshPage()"
    >
      <EmptyState
        v-if="page && !page.plan"
        :title="t('programme-planning.plan.none.title')"
        :description="t('programme-planning.plan.none.description', { season: page.season.name })"
        icon="i-lucide-layout-dashboard"
        :action="{ label: t('programme-planning.board.back'), to: `/console/programme/${page.season.slug}` }"
      />
      <DragDropProvider
        v-else
        :sensors="sensors"
        @drag-end="onDragEnd"
      >
        <div class="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <ProgrammePlanningTray
            v-if="page?.may.viewEntries"
            :entries="tray"
            :describe="describe"
            :actions="entryActions"
            :draggable="draggable"
          />

          <div class="min-w-0 space-y-4">
            <UTabs
              :model-value="view"
              :items="views"
              :content="false"
              size="sm"
              class="w-fit"
              :aria-label="t('programme-planning.season.views')"
              @update:model-value="v => showView(String(v))"
            />
            <DataBoundary
              v-if="view === 'season'"
              :data="season"
              :status="seasonStatus"
              :error="seasonError"
              @retry="refreshSeason()"
            >
              <EmptyState
                v-if="season && !season.spaces.length"
                :title="t('programme-planning.board.no-spaces.title')"
                :description="t('programme-planning.board.no-spaces.description')"
                icon="i-lucide-door-open"
              />
              <ProgrammePlanningSeasonBoard
                v-else-if="season"
                :season="season"
                :slots="slots"
              />
            </DataBoundary>
            <DataBoundary
              v-else
              :data="board"
              :status="status"
              :error="error"
              @retry="refresh()"
            >
              <div
                v-if="board && day"
                class="space-y-4"
              >
                <ProgrammePlanningDayNav
                  :day="day.day"
                  :tabs="tabs"
                  :before="board.before"
                  :after="board.after"
                  @go="go"
                />
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h2 class="text-lg font-semibold text-highlighted">
                    {{ dayLong(day.day) }}
                  </h2>
                  <UButton
                    v-if="warningRows.length"
                    :label="asking ? t('programme-planning.warnings.panel.open', { count: asking }) : t('programme-planning.warnings.panel.title')"
                    icon="i-lucide-triangle-alert"
                    :color="asking ? 'warning' : 'neutral'"
                    variant="outline"
                    size="sm"
                    @click="warningsOpen = true"
                  />
                </div>
                <EmptyState
                  v-if="!board.spaces.length"
                  :title="t('programme-planning.board.no-spaces.title')"
                  :description="t('programme-planning.board.no-spaces.description')"
                  icon="i-lucide-door-open"
                />
                <ProgrammePlanningDayBoard
                  v-else
                  :day="day"
                  :spaces="board.spaces"
                  :occupancy="board.occupancy"
                  :movable="page?.may.manage"
                />
                <ProgrammePlanningPlacedToday
                  v-if="placedToday.length"
                  :placed="placedToday"
                  :words="placedWords"
                  :actions="placedActions"
                />
              </div>
            </DataBoundary>
          </div>
        </div>
      </DragDropProvider>
    </DataBoundary>
    <ProgrammePlanningPlaceDialog
      v-if="planId && board"
      v-model:open="placing"
      :plan-id="planId"
      :version="board.plan.version"
      :spaces="board.spaces"
      :target="target"
      :starts-at="startOf"
      @saved="reload()"
    />
    <ProgrammePlanningSlotPlaceDialog
      v-if="planId && board"
      v-model:open="slotting"
      :plan-id="planId"
      :version="board.plan.version"
      :slots="slots"
      :entry="slotEntry"
      @saved="reload()"
    />
    <ProgrammePlanningLineUpDialog
      v-if="planId && board"
      v-model:open="joiningOpen"
      :plan-id="planId"
      :version="board.plan.version"
      :entry="joining"
      :hosts="joining ? hostsFor(joining.id) : []"
      @saved="reload()"
    />
    <ProgrammePlanningAcknowledgeDialog
      v-if="planId"
      v-model:open="acknowledgingOpen"
      :plan-id="planId"
      :target="weighing"
      @acknowledged="reload()"
    />
    <ProgrammePlanningWarningsPanel
      v-model:open="warningsOpen"
      :groups="warningGroups"
      :actions="r => acknowledging(r.warning, r.title)"
      @show="d => { warningsOpen = false; go(d) }"
    />
    <ProgrammePlanningPublishDialog
      v-if="planId"
      v-model:open="publishing"
      :plan-id="planId"
      @published="reload()"
    />
  </PageFrame>
</template>
