<!-- The planner (screen P1): a week of calls on the shared calendar, drafts outlined and labelled, the
     rooms' other uses under each day, and on a phone a list by day. Managers choose a day to make a
     call there, open a call to change it, issue the week's call sheet, and drag a call to another day. -->
<script setup lang="ts">
import type { Column } from '../composables/useBreakdown'
import type { Schedule } from '../../server/schedules'
import type { Unit } from '../../server/units'

const props = defineProps<{
  productionId: string
  canManage: boolean
  schedule: Schedule
  kinds: { id: string, label: string }[]
  people: Column[]
  units: Unit[]
  /** Who is in a unit, so the call editor knows everyone a call names. */
  membersOf: (unitId: string) => string[]
}>()
const { t } = useT()
const planner = await usePlanner(() => props.productionId, () => props.kinds, () => props.canManage)
const { data, status, error, refresh, days, heading, step, thisWeek, inWeek, items, drafts, open, editing, newDay, startNew, close, show } = planner
const { move } = useMoveCall({ calls: () => data.value?.calls ?? [], moved: () => refresh() })
const away = useAwayStrip(() => props.productionId, () => days.value[0]!)
const roomUses = useRoomUses(() => props.productionId, () => days.value[0]!)
const issuing = ref(false)
const copying = useCopyWeek(() => props.productionId, async () => {
  await refresh()
  step(1)
})

const panel = computed({
  get: () => props.canManage && open.value !== null,
  set: (now: boolean) => { if (!now) close() },
})
const inPeriod = (day: string) => day >= props.schedule.firstDate && day <= props.schedule.lastDate
function onDay(day: string) {
  if (props.canManage) startNew(day)
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center gap-2">
      <IconButton
        icon="i-lucide-chevron-left"
        :label="t('rehearsals.planner.previous')"
        @click="step(-1)"
      />
      <UButton
        :label="t('rehearsals.planner.this-week')"
        color="neutral"
        variant="outline"
        @click="thisWeek()"
      />
      <IconButton
        icon="i-lucide-chevron-right"
        :label="t('rehearsals.planner.next')"
        @click="step(1)"
      />
      <h3
        class="text-sm font-semibold"
        aria-live="polite"
      >
        {{ heading }}
      </h3>
      <div
        v-if="canManage"
        class="ms-auto flex flex-wrap gap-2"
      >
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-plus"
          :label="t('rehearsals.planner.new')"
          @click="startNew(days.find(inPeriod) ?? days[0]!)"
        />
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-copy"
          :label="t('rehearsals.planner.copy-week')"
          :loading="copying.busy.value"
          @click="copying.copy(days[0]!, inWeek)"
        />
        <UButton
          icon="i-lucide-send"
          :label="drafts ? t('rehearsals.planner.issue', { count: drafts }) : t('rehearsals.planner.issue-none')"
          @click="issuing = true"
        />
      </div>
    </div>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <CalendarBoard
        view="week"
        :days="days"
        :items="items"
        :empty="t('rehearsals.planner.empty')"
        :legend="rehearsalsLegend(t)"
        @day="onDay"
        @move="move"
      >
        <template #day-note="{ day }">
          <RehearsalsAwayStrip :people="away(day)" />
          <RehearsalsRoomUses :uses="roomUses(day)" />
        </template>
      </CalendarBoard>
    </DataBoundary>
    <RehearsalsSheetList
      v-if="data?.sheets.length"
      :production-id="productionId"
      :sheets="data.sheets"
    />
    <RehearsalsCallEditor
      v-if="canManage"
      v-model:open="panel"
      :production-id="productionId"
      :call="editing"
      :day="newDay"
      :schedule="schedule"
      :kinds="kinds"
      :people="people"
      :units="units"
      :members-of="membersOf"
      :away="away"
      :attendance="data?.attendance"
      @saved="refresh()"
      @made="show"
    />
    <RehearsalsIssueSheet
      v-if="canManage"
      v-model:open="issuing"
      :production-id="productionId"
      :from="days[0]!"
      :to="days[6]!"
      :drafts="drafts"
      @issued="refresh()"
    />
  </div>
</template>
