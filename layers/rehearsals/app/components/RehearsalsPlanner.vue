<!-- The planner (screen P1): a week of calls on the shared calendar, drafts outlined and labelled, and
     on a phone a list by day. Managers choose a day to make a call there, open a call to change it, and
     issue the week's call sheet; the button says how many drafts it will publish. -->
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
}>()
const { t } = useT()
const planner = await usePlanner(() => props.productionId, () => props.kinds)
const { data, status, error, refresh, days, heading, step, items, drafts, open, editing, newDay, startNew, close, show } = planner
const issuing = ref(false)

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
      <h3 class="text-sm font-semibold">
        {{ heading }}
      </h3>
      <IconButton
        icon="i-lucide-chevron-right"
        :label="t('rehearsals.planner.next')"
        @click="step(1)"
      />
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
        @day="onDay"
      />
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
