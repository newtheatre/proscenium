<!-- The Rehearsals tab of a production's workspace (part 5): the rehearsal period, set the first time
     here, the planner's week of calls (P1, P2), the team's availability (P4), and the breakdown into units with who is in each (P3). -->
<script setup lang="ts">
const props = defineProps<{ productionId: string }>()
const { t } = useT()
const { span } = useDates()
const breakdown = await useBreakdown(() => props.productionId)
const { data, status, error, refresh } = breakdown
const editing = ref(false)
const importing = ref(false)
const rooms = await useUsualRooms()

const facts = computed(() => {
  const s = data.value?.schedule
  if (!s) return []
  return [
    { label: t('rehearsals.schedule.period'), value: span(s.firstDate, s.lastDate) },
    ...(s.defaultStart ? [{ label: t('rehearsals.schedule.usual-start'), value: s.defaultStart }] : []),
    ...(s.defaultBookableId ? [{ label: t('rehearsals.schedule.usual-room'), value: rooms.nameOf(s.defaultBookableId) ?? t('rehearsals.schedule.room-hidden') }] : []),
    ...(s.defaultPlace ? [{ label: t('rehearsals.schedule.usual-place'), value: s.defaultPlace }] : []),
  ]
})
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <EmptyState
        v-if="!d.schedule"
        icon="i-lucide-calendar-range"
        :title="t('rehearsals.schedule.none')"
        :description="t('rehearsals.schedule.none-help')"
      >
        <UButton
          v-if="d.canManage"
          icon="i-lucide-calendar-plus"
          :label="t('rehearsals.schedule.set')"
          @click="editing = true"
        />
      </EmptyState>
      <div
        v-else
        class="space-y-6"
      >
        <PageSection :title="t('rehearsals.schedule.title')">
          <template
            v-if="d.canManage"
            #actions
          >
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-pencil"
              :label="t('rehearsals.schedule.change')"
              @click="editing = true"
            />
          </template>
          <FactStrip :facts="facts" />
        </PageSection>
        <PageSection
          :title="t('rehearsals.planner.heading')"
          :description="t('rehearsals.planner.help')"
        >
          <RehearsalsPlanner
            :production-id="productionId"
            :can-manage="d.canManage"
            :schedule="d.schedule"
            :kinds="d.kinds"
            :people="breakdown.people.value"
            :units="d.units"
            :members-of="breakdown.membersOf"
          />
        </PageSection>
        <PageSection
          :title="t('rehearsals.availability.title')"
          :description="t('rehearsals.availability.help')"
        >
          <RehearsalsAvailability
            :production-id="productionId"
            :schedule="d.schedule"
            :can-manage="d.canManage"
          />
        </PageSection>
        <PageSection
          :title="t('rehearsals.breakdown.title')"
          :description="t('rehearsals.breakdown.help')"
        >
          <template
            v-if="d.canManage"
            #actions
          >
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-clipboard-paste"
              :label="t('rehearsals.breakdown.paste')"
              @click="importing = true"
            />
          </template>
          <RehearsalsBreakdown :breakdown="breakdown" />
        </PageSection>
      </div>
      <RehearsalsScheduleDialog
        v-model:open="editing"
        :production-id="productionId"
        :schedule="d.schedule"
        @saved="refresh()"
      />
      <RehearsalsUnitImport
        v-model:open="importing"
        :breakdown="breakdown"
      />
    </template>
  </DataBoundary>
</template>
