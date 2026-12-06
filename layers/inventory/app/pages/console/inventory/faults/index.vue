<!-- Faults (S8, INV-37): the repair queue, open faults by department, unsafe first and then oldest. -->
<script setup lang="ts">
import type { FaultList } from '../../../../../shared/faults'

const { t } = useT()
const { data, status, error, refresh } = await useAPI<FaultList>('/api/inventory/faults', { key: 'inventory:faults' })
const { groups } = useFaultList(data)
</script>

<template>
  <PageFrame :title="t('inventory.navigation.faults.label')">
    <template #primary>
      <UButton
        icon="i-lucide-triangle-alert"
        :label="t('inventory.fault.report')"
        to="/console/inventory/faults/new"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div class="space-y-6">
        <EmptyState
          v-if="!groups.length"
          icon="i-lucide-badge-check"
          :title="t('inventory.faults.none')"
        />
        <PageSection
          v-for="g in groups"
          :key="g.id"
          :title="g.name"
          :description="t('inventory.faults.count', { count: g.faults.length })"
        >
          <RecordList
            flush
            :label="g.name"
          >
            <RecordListItem
              v-for="f in g.faults"
              :key="f.id"
              :to="`/console/inventory/faults/${f.id}`"
              icon="i-lucide-triangle-alert"
              :name="`${f.tag} · ${f.name}`"
              :description="f.text"
            >
              <StatusBadge
                :tone="f.badge.tone"
                :label="f.badge.label"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
