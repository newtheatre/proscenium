<!-- Inspections due (S7, INV-28): everything failed, overdue or due within the reminder window, grouped
     by kind, overdue first. "Start a session" runs one kind over many items, such as a PAT day. -->
<script setup lang="ts">
import type { DueList } from '../../../../../shared/inspections'

const { t } = useT()
const { day } = useDates()
const { data, status, error, refresh } = await useAPI<DueList>('/api/inventory/inspections', { key: 'inventory:inspections' })
const { groups, kindItems } = useInspectionsDue(data)
const sessionFor = (id: string) => `/console/inventory/inspections/session?kind=${encodeURIComponent(id)}`
// Choosing the kind is the menu itself, so a session starts in two presses.
const kindMenu = computed(() => kindItems.value.map(k => ({ label: k.label, to: sessionFor(k.value) })))
</script>

<template>
  <PageFrame :title="t('inventory.navigation.inspections.label')">
    <template #primary>
      <UDropdownMenu
        v-if="kindMenu.length"
        :items="kindMenu"
        :content="{ align: 'end' }"
      >
        <UButton
          icon="i-lucide-scan-barcode"
          trailing-icon="i-lucide-chevron-down"
          :label="t('inventory.inspections.start')"
        />
      </UDropdownMenu>
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <div class="space-y-6">
          <p class="text-sm text-muted">
            {{ t('inventory.inspections.window', { date: day(d.dueBy) }) }}
          </p>
          <EmptyState
            v-if="!groups.length"
            icon="i-lucide-clipboard-check"
            :title="t('inventory.inspections.none')"
          />
          <PageSection
            v-for="g in groups"
            :key="g.id"
            :title="g.name"
            :description="t('inventory.inspections.count', { count: g.dues.length })"
          >
            <template #actions>
              <UButton
                color="neutral"
                variant="outline"
                icon="i-lucide-scan-barcode"
                :label="t('inventory.inspections.start')"
                :to="sessionFor(g.id)"
              />
            </template>
            <RecordList
              flush
              :label="g.name"
            >
              <RecordListItem
                v-for="row in g.dues"
                :key="row.itemId"
                :to="`/console/inventory/items/${row.itemId}`"
                icon="i-lucide-package"
                :name="`${row.tag} · ${row.name}`"
                :description="row.department"
              >
                <StatusBadge
                  :tone="row.badge.tone"
                  :label="row.badge.label"
                />
              </RecordListItem>
            </RecordList>
          </PageSection>
        </div>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
