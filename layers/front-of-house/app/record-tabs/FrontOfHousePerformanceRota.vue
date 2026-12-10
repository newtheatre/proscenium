<!-- The Rota tab on a performance's page (UI-48; Front of house specification, part 5, "Performance
     rota"): each shift with its call, places filled of wanted and who is on it, and the way to the
     night's full rota, where people are added and shifts changed. -->
<script setup lang="ts">
import { rotaShiftName } from '../utils/rota'

const props = defineProps<{ recordId: string }>()
const { t } = useT()
const { data, status, error, refresh, summary, describe, badge, rotaTo } = await usePerformanceRota(() => props.recordId)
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
        v-if="!d.shifts.length"
        :title="t('front-of-house.performance-rota.empty.title')"
        :description="t('front-of-house.performance-rota.empty.description')"
        icon="i-lucide-calendar-range"
        :action="rotaTo ? { label: t('front-of-house.performance-rota.empty.action'), to: rotaTo, icon: 'i-lucide-plus' } : undefined"
      />
      <PageSection
        v-else
        :title="t('front-of-house.performance-rota.title')"
        :description="summary"
      >
        <template
          v-if="rotaTo"
          #actions
        >
          <UButton
            color="neutral"
            variant="outline"
            trailing-icon="i-lucide-arrow-right"
            :to="rotaTo"
            :label="t('front-of-house.performance-rota.open')"
          />
        </template>
        <RecordList :label="t('front-of-house.performance-rota.title')">
          <RecordListItem
            v-for="s in d.shifts"
            :key="s.id"
            icon="i-lucide-users"
            :name="rotaShiftName(s)"
            :description="describe(s)"
            :muted="s.state === 'cancelled'"
          >
            <StatusBadge v-bind="badge(s)" />
          </RecordListItem>
        </RecordList>
      </PageSection>
    </template>
  </DataBoundary>
</template>
