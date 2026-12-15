<!-- PD-35: the engaged production on a company's engagement page, for its contacts and for staff:
     the tasks still counted, in due order, and each submitted show report's summary. -->
<script setup lang="ts">
import type { EngagementWork } from '../../shared/engagement'

defineProps<{ data: EngagementWork | null }>()
const { t } = useT()
const { dayNamed, dateTime } = useDates()
</script>

<template>
  <div
    v-if="data"
    class="space-y-4"
  >
    <RecordList
      v-if="data.tasks.length"
      :label="t('productions.engagement.tasks')"
    >
      <RecordListItem
        v-for="task in data.tasks"
        :key="task.id"
        :name="task.title"
        :description="task.dueOn ? t('productions.engagement.due', { date: dayNamed(task.dueOn) }) : t('productions.engagement.no-date')"
        :icon="task.kind === 'milestone' ? 'i-lucide-flag' : 'i-lucide-square-check'"
        :muted="task.state === 'done'"
      >
        <StatusBadge
          v-if="task.state === 'done'"
          tone="success"
          :label="t('productions.engagement.done')"
        />
        <StatusBadge
          v-else-if="task.overdue"
          tone="warning"
          :label="t('productions.engagement.overdue')"
        />
      </RecordListItem>
    </RecordList>
    <RecordList
      v-if="data.reports.length"
      :label="t('productions.engagement.reports')"
    >
      <RecordListItem
        v-for="report in data.reports"
        :key="report.performanceId"
        :name="report.label ? `${dateTime(report.startsAt)} · ${report.label}` : dateTime(report.startsAt)"
        :description="report.summary || t('productions.engagement.no-summary')"
        icon="i-lucide-clipboard-check"
        align="start"
      />
    </RecordList>
    <EmptyState
      v-else
      :title="t('productions.engagement.no-reports')"
      :description="t('productions.engagement.no-reports-description')"
      icon="i-lucide-clipboard"
    />
  </div>
</template>
