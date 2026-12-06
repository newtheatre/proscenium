<!-- Performances and their show reports (S5, S8, S18): the state of each, late ones marked. -->
<script setup lang="ts">
import type { ReportListRow } from '../../shared/show-reports'

const props = defineProps<{ rows: ReportListRow[], to: (row: ReportListRow) => string, showProduction?: boolean, flush?: boolean }>()
const { t } = useT()
const { dateTime } = useDates()
const tone = (r: ReportListRow): 'neutral' | 'success' | 'danger' | 'warning' => r.cancelled ? 'neutral' : r.state === 'submitted' ? 'success' : r.late ? 'danger' : 'warning'
const stateLabel = (r: ReportListRow) => r.cancelled ? t('productions.report.states.cancelled') : r.late ? t('productions.report.states.late') : t(`productions.report.states.${r.state}`)
const name = (r: ReportListRow) => props.showProduction ? `${r.productionTitle}, ${dateTime(r.startsAt)}` : dateTime(r.startsAt)
</script>

<template>
  <EmptyState
    v-if="!rows.length"
    icon="i-lucide-clipboard-list"
    :title="t('productions.report.none-listed')"
  />
  <RecordList
    v-else
    :label="t('productions.report.list-title')"
    :flush="flush"
  >
    <RecordListItem
      v-for="r in rows"
      :key="r.performanceId"
      icon="i-lucide-clipboard-list"
      :name="name(r)"
      :description="r.label ?? undefined"
      :to="r.cancelled ? undefined : to(r)"
      :muted="r.cancelled"
    >
      <StatusBadge
        :tone="tone(r)"
        :label="stateLabel(r)"
      />
    </RecordListItem>
  </RecordList>
</template>
