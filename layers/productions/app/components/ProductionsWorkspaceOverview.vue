<!-- The workspace's Overview (S14): who to ask (the leads) and what comes next on the schedule. Tasks and
     the latest show report join when they are built. -->
<script setup lang="ts">
import type { ScheduleEntry, Workspace } from '../../shared/productions'

const props = defineProps<{ workspace: Workspace }>()
const { t } = useT()
const { dateTime } = useDates()
const leads = computed(() => props.workspace.team.filter(m => m.lead))
const { data: schedule } = await useAPI<{ entries: ScheduleEntry[] }>(() => `/api/productions/${encodeURIComponent(props.workspace.production.id)}/schedule`, {
  key: `productions:overview:${props.workspace.production.id}`,
  immediate: props.workspace.canSchedule,
  default: () => ({ entries: [] }),
})
const next = computed(() => (schedule.value?.entries ?? []).slice(0, 3)) // not-policy: a glance, the Schedule tab has the rest
const title = (e: ScheduleEntry) => e.title || t(`productions.schedule.kinds.${e.kind}`)
</script>

<template>
  <div class="grid gap-6 lg:grid-cols-2">
    <PageSection :title="t('productions.workspace.who-to-ask')">
      <EmptyState
        v-if="!leads.length"
        :title="t('productions.team.no-lead')"
      />
      <RecordList
        v-else
        :label="t('productions.workspace.who-to-ask')"
        flush
      >
        <RecordListItem
          v-for="m in leads"
          :key="m.teamMemberId"
          icon="i-lucide-user"
          :name="m.name"
          :description="m.positionName"
        />
      </RecordList>
    </PageSection>
    <PageSection
      v-if="workspace.canSchedule"
      :title="t('productions.workspace.coming-up')"
    >
      <EmptyState
        v-if="!next.length"
        :title="t('productions.schedule.empty')"
      />
      <RecordList
        v-else
        :label="t('productions.workspace.coming-up')"
        flush
      >
        <RecordListItem
          v-for="e in next"
          :key="`${e.source}:${e.at}:${e.title}`"
          icon="i-lucide-calendar"
          :name="title(e)"
          :description="dateTime(e.at)"
          :to="e.to"
        />
      </RecordList>
    </PageSection>
  </div>
</template>
