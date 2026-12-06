<!-- The workspace's Overview (S14): my tasks on this production, what comes next on the schedule, the
     show reports that want attention or came in last, and who to ask (the leads). -->
<script setup lang="ts">
import type { ScheduleEntry, Workspace } from '../../shared/productions'
import type { ReportListRow } from '../../shared/show-reports'

const props = defineProps<{ workspace: Workspace }>()
const { t } = useT()
const { dateTime } = useDates()
const route = useRoute()
const router = useRouter()
const id = computed(() => props.workspace.production.id)
const leads = computed(() => props.workspace.team.filter(m => m.lead))
const mine = computed(() => [{ id: id.value, title: props.workspace.production.title, slug: props.workspace.production.slug }])
const { data: schedule } = await useAPI<{ entries: ScheduleEntry[] }>(() => `/api/productions/${encodeURIComponent(id.value)}/schedule`, {
  key: `productions:overview:${id.value}`,
  immediate: props.workspace.canSchedule,
  default: () => ({ entries: [] }),
})
const { data: reports } = await useAPI<{ rows: ReportListRow[] }>(() => `/api/productions/${encodeURIComponent(id.value)}/show-reports`, {
  key: `productions:show-reports:${id.value}`,
  immediate: props.workspace.canReports,
  default: () => ({ rows: [] }),
})
const next = computed(() => (schedule.value?.entries ?? []).slice(0, 3)) // not-policy: a glance, the Schedule tab has the rest
const title = (e: ScheduleEntry) => e.title || t(`productions.schedule.kinds.${e.kind}`)
// Outstanding ones first (late, then still to write), then the last one submitted.
const worth = computed(() => {
  const rows = (reports.value?.rows ?? []).filter(r => !r.cancelled)
  const open = rows.filter(r => r.state !== 'submitted' && (r.late || r.state === 'draft'))
  const last = rows.filter(r => r.state === 'submitted').sort((a, b) => b.startsAt - a.startsAt)[0]
  return [...open, ...(last ? [last] : [])]
})
const reportLink = (r: ReportListRow) => router.resolve({ query: { ...route.query, tab: 'show-reports', performance: r.performanceId } }).fullPath
const tab = (name: string) => router.resolve({ query: { ...route.query, tab: name } }).fullPath
</script>

<template>
  <div class="grid gap-6 lg:grid-cols-2">
    <ProductionsMyTasks
      v-if="workspace.canSchedule"
      :productions="mine"
      :limit="5"
      :more="tab('tasks')"
    />
    <PageSection
      v-if="workspace.canSchedule"
      :title="t('productions.workspace.coming-up')"
    >
      <template
        v-if="next.length"
        #actions
      >
        <UButton
          :label="t('productions.workspace.whole-schedule')"
          :to="tab('schedule')"
          color="neutral"
          variant="ghost"
          trailing-icon="i-lucide-arrow-right"
        />
      </template>
      <EmptyState
        v-if="!next.length"
        icon="i-lucide-calendar-days"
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
    <PageSection
      v-if="workspace.canReports && worth.length"
      :title="t('productions.workspace.show-reports')"
    >
      <template #actions>
        <UButton
          :label="t('productions.report.all-performances')"
          :to="tab('show-reports')"
          color="neutral"
          variant="ghost"
          trailing-icon="i-lucide-arrow-right"
        />
      </template>
      <ProductionsShowReportList
        :rows="worth"
        :to="reportLink"
        flush
      />
    </PageSection>
    <PageSection :title="t('productions.workspace.who-to-ask')">
      <EmptyState
        v-if="!leads.length"
        icon="i-lucide-users"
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
  </div>
</template>
