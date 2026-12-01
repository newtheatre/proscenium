<!-- The board (screen 3, PP-03): one operating day at a time, spaces across and time down, with the
     tray beside it; or the Season view (screen 4), spaces against every day with the offered slots. The days come fourteen at a time in one read; the tabs pick a day within them and
     Earlier and Later move to the next fourteen. Entries are decided from the tray and dragged onto a
     space, or placed from their menu; a draft placement is dragged, or moved and removed from the
     day's list (PP-04, PP-07). Publish opens the review (PP-06). Someone else's change reads the board again (P8). -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { DragDropProvider, PointerSensor } from '@dnd-kit/vue'
import type { BoardAnswer, PlaceTarget, TrayEntry as Entry } from '../../../../../shared/board'
import type { Placed } from '../../../../composables/usePlacedToday'
import { canAcknowledge } from '../../../../../shared/warnings'

definePageMeta({ layout: 'console' })

interface Page { season: { id: string, slug: string, name: string }, plan: { id: string } | null, may: { manage: boolean, publish: boolean, viewEntries: boolean, manageEntries: boolean } }

const { t } = useT()
const warningWords = useWarningWords()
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
const { decide, remove, rubOut, leave } = writes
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
const joining = ref<{ id: string, title: string, host?: string, pencil?: boolean } | null>(null)
const joiningOpen = computed({ get: () => !!joining.value, set: (v) => { if (!v) joining.value = null } })
function entryActions(e: Entry): DropdownMenuItem[] {
  const opening = { label: t('programme-planning.entry-page.open'), icon: 'i-lucide-file-text', to: `/console/programme/entries/${e.id}` }
  return page.value?.may.manageEntries ? [opening, ...decisions(e)] : [opening]
}
function decisions(e: Entry): DropdownMenuItem[] {
  const withdraw = { label: t('programme-planning.decide.withdraw'), icon: 'i-lucide-undo-2', onSelect: () => decide(e, 'withdraw') }
  const inSlot = slots.value.length ? [{ label: t('programme-planning.slot.place-in'), icon: 'i-lucide-calendar-range', onSelect: () => toSlot(e) }] : []
  if (e.state === 'accepted') {
    return [
      { label: t('programme-planning.placement.place'), icon: 'i-lucide-calendar-plus', onSelect: () => open({ kind: 'place', entryId: e.id, title: e.title }) },
      ...inSlot,
      { label: t('programme-planning.line-up.open'), icon: 'i-lucide-list-ordered', onSelect: () => { joining.value = { id: e.id, title: e.title } } },
      withdraw,
    ]
  }
  return [
    { label: t('programme-planning.pencil.add'), icon: 'i-lucide-pencil', onSelect: () => open({ kind: 'pencil', entryId: e.id, title: e.title }) },
    ...(slots.value.length ? [{ label: t('programme-planning.slot.pencil-in'), icon: 'i-lucide-calendar-range', onSelect: () => toSlot(e) }] : []),
    { label: t('programme-planning.line-up.pencil-open'), icon: 'i-lucide-list-plus', onSelect: () => { joining.value = { id: e.id, title: e.title, pencil: true } } },
    { label: t('programme-planning.decide.accept'), icon: 'i-lucide-circle-check', onSelect: () => decide(e, 'accept') },
    { label: t('programme-planning.decide.decline'), icon: 'i-lucide-circle-x', onSelect: () => decide(e, 'decline') },
    withdraw,
  ]
}

function placedActions(p: Placed): DropdownMenuItem[] {
  if (!page.value?.may.manage) return []
  const acts = p.item.lineUp.map(a => a.pencil
    ? { label: t('programme-planning.line-up.rub-out', { title: a.title }), icon: 'i-lucide-eraser', onSelect: () => rubOut({ id: a.itemId, title: a.title }) }
    : { label: t('programme-planning.line-up.remove', { title: a.title }), icon: 'i-lucide-list-x', onSelect: () => leave(a) })
  return [...(p.movable ? moves(p) : []), ...acts, ...acknowledging(p)]
}
function moves(p: Placed): DropdownMenuItem[] {
  const at = { title: p.title, spaceId: p.spaceId, startsAt: p.item.from }
  return p.pencil
    ? [
        { label: t('programme-planning.placement.move'), icon: 'i-lucide-move', onSelect: () => open({ kind: 'move-pencil', pencilId: p.item.record.id, ...at }) },
        { label: t('programme-planning.pencil.remove'), icon: 'i-lucide-eraser', color: 'error' as const, onSelect: () => rubOut({ id: p.item.record.id, title: p.title }) },
      ]
    : [
        { label: t('programme-planning.placement.move'), icon: 'i-lucide-move', onSelect: () => open({ kind: 'move', performanceId: p.item.record.id, ...at }) },
        { label: t('programme-planning.placement.remove'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => remove({ id: p.item.record.id, title: p.title }) },
      ]
}
// W11: each soft warning can be acknowledged once weighed, or the acknowledgement withdrawn.
function acknowledging(p: Placed): DropdownMenuItem[] {
  return (p.item.placement?.warnings ?? []).filter(w => canAcknowledge(w.kind)).map((w) => {
    const warning = warningWords(w)
    return w.acknowledged
      ? { label: t('programme-planning.acknowledge.withdraw', { warning }), icon: 'i-lucide-rotate-ccw', onSelect: () => writes.send('/acknowledgements', 'POST', { key: w.key, withdraw: true }, t('programme-planning.acknowledge.withdrawn', { warning, title: p.title })) }
      : { label: t('programme-planning.acknowledge.open', { warning }), icon: 'i-lucide-check-check', onSelect: () => { weighing.value = { key: w.key, warning, title: p.title } } }
  })
}
const weighing = ref<{ key: string, warning: string, title: string } | null>(null)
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
                <div class="flex flex-wrap items-center gap-2">
                  <UButton
                    :label="t('programme-planning.board.earlier')"
                    icon="i-lucide-chevron-left"
                    color="neutral"
                    variant="outline"
                    size="sm"
                    :disabled="!board.before"
                    @click="go(board.before)"
                  />
                  <TabStrip class="min-w-0 flex-1">
                    <UTabs
                      :model-value="day.day"
                      :items="tabs"
                      :content="false"
                      variant="link"
                      :ui="{ list: 'overflow-x-auto overflow-y-hidden [scrollbar-width:none]', trigger: 'shrink-0', label: 'whitespace-nowrap overflow-visible' }"
                      :aria-label="t('programme-planning.board.days')"
                      @update:model-value="v => go(String(v))"
                    />
                  </TabStrip>
                  <UButton
                    :label="t('programme-planning.board.later')"
                    trailing-icon="i-lucide-chevron-right"
                    color="neutral"
                    variant="outline"
                    size="sm"
                    :disabled="!board.after"
                    @click="go(board.after)"
                  />
                </div>
                <h2 class="text-lg font-semibold text-highlighted">
                  {{ dayLong(day.day) }}
                </h2>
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
                <PageSection
                  v-if="placedToday.length"
                  :title="t('programme-planning.placement.today')"
                >
                  <RecordList flush>
                    <RecordListItem
                      v-for="p in placedToday"
                      :key="p.item.record.id"
                      :icon="p.hard ? 'i-lucide-octagon-x' : p.pencil ? 'i-lucide-pencil' : 'i-lucide-calendar'"
                      :name="p.title"
                      :description="placedWords(p)"
                    >
                      <RowActions
                        v-if="placedActions(p).length"
                        :items="placedActions(p)"
                        :label="t('programme-planning.placement.actions', { title: p.title })"
                      />
                    </RecordListItem>
                  </RecordList>
                </PageSection>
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
    <ProgrammePlanningPublishDialog
      v-if="planId"
      v-model:open="publishing"
      :plan-id="planId"
      @published="reload()"
    />
  </PageFrame>
</template>
