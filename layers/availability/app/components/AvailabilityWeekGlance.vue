<!-- The person's own week at a glance, read-only (AV-24 on a production's tab): My availability's grid
     and key for the days from `from` to `to`, with what holds them elsewhere. Changing it is on S1. -->
<script setup lang="ts">
import type { Mine } from '../composables/useMyAvailability'

const props = defineProps<{ from: string, to: string }>()
const { t } = useT()
const dates = useDates()
const query = computed(() => ({ from: props.from, to: props.to }))
const { data, status, error, refresh } = await useAPI<Mine>('/api/availability/me', { key: computed(() => `availability:me:${props.from}:${props.to}`), query, watch: [query] })
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <div
        class="space-y-2"
        role="group"
        :aria-label="t('availability.production-tab.glance', { period: dates.range(from, to) })"
      >
        <AvailabilityWeekGrid
          :days="d.days.filter(x => x.date >= from && x.date <= to)"
          :step="d.grid.step"
          :day-starts="d.grid.dayStarts"
          :today="d.today"
          :horizon="d.horizon"
          :commitments="d.commitments"
          readonly
        />
        <AvailabilityLegend :commitments="Object.keys(d.commitments).length > 0" />
      </div>
    </template>
  </DataBoundary>
</template>
