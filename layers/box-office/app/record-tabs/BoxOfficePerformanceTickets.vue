<!-- The Tickets tab on a performance's page (UI-48): where this night's sales stand, seats sold of the
     night's seats, when it goes on and off sale, what it still needs before it can go on sale, and the
     way to the night's set-up, where all of it is changed. -->
<script setup lang="ts">
const props = defineProps<{ recordId: string }>()
const { t } = useT()
const { data, status, error, refresh, badge, facts, missing, setUpTo } = await usePerformanceTickets(() => props.recordId)
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <div class="space-y-4">
      <PageSection :title="t('box-office.performance-tickets.title')">
        <template #actions>
          <StatusBadge v-bind="badge" />
        </template>
        <FactStrip :facts="facts" />
        <template
          v-if="setUpTo"
          #footer
        >
          <UButton
            :to="setUpTo"
            color="neutral"
            variant="outline"
            trailing-icon="i-lucide-arrow-right"
            :label="t('box-office.performance-tickets.open')"
          />
        </template>
      </PageSection>
      <RecordChecks
        v-if="missing.length"
        :title="t('box-office.setup.checklist')"
        :checks="missing"
      />
    </div>
  </DataBoundary>
</template>
