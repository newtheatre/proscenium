<!-- The night report in a performance's Reports tab (UI-48; Front of house specification, part 5,
     "Night report"): whether it is signed off and by whom, its timings and counts, and the way to the
     report itself, where it is written and signed off. -->
<script setup lang="ts">
const props = defineProps<{ recordId: string }>()
const { t } = useT()
const { data, status, error, refresh, standing, counts, timings, badge, reportTo, leads } = await usePerformanceNightReport(() => props.recordId)
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageSection
      :title="standing"
      :description="counts"
    >
      <template #actions>
        <StatusBadge v-bind="badge" />
      </template>
      <FactStrip :facts="timings" />
      <template
        v-if="reportTo"
        #footer
      >
        <UButton
          :to="reportTo"
          :color="leads ? 'primary' : 'neutral'"
          :variant="leads ? 'solid' : 'outline'"
          trailing-icon="i-lucide-arrow-right"
          :label="t('front-of-house.performance-report.open')"
        />
      </template>
    </PageSection>
  </DataBoundary>
</template>
