<!-- The dates of a series, each with what would happen to it (rules R4 and R6). A refused date can be
     left out; the parent decides what leaving out means. -->
<script setup lang="ts">
export interface SeriesDate { date: string, outcome: 'confirm' | 'request' | 'refused', reason: string | null }

defineProps<{ occurrences: SeriesDate[] }>()
const leftOut = defineModel<string[]>('leftOut', { required: true })

const { t } = useT()
const dates = useDates()

const badge = (o: SeriesDate) => leftOut.value.includes(o.date)
  ? { color: 'neutral' as const, label: t('spaces.book.left-out') }
  : o.outcome === 'refused'
    ? { color: 'error' as const, label: t('spaces.book.outcome.refused') }
    : o.outcome === 'request'
      ? { color: 'warning' as const, label: t('spaces.book.outcome.request') }
      : { color: 'success' as const, label: t('spaces.book.outcome.confirm') }
function toggle(date: string, out: boolean | 'indeterminate') {
  leftOut.value = out === true ? [...leftOut.value, date] : leftOut.value.filter(d => d !== date)
}
</script>

<template>
  <RecordList :label="t('spaces.book.dates')">
    <RecordListItem
      v-for="o in occurrences"
      :key="o.date"
      :name="dates.dayNamed(o.date)"
      :description="o.outcome === 'refused' ? o.reason ?? undefined : undefined"
      :muted="leftOut.includes(o.date)"
    >
      <UBadge
        :color="badge(o).color"
        variant="subtle"
        :label="badge(o).label"
      />
      <UCheckbox
        v-if="o.outcome === 'refused'"
        :model-value="leftOut.includes(o.date)"
        :label="t('spaces.book.leave-out')"
        @update:model-value="toggle(o.date, $event)"
      />
    </RecordListItem>
  </RecordList>
</template>
