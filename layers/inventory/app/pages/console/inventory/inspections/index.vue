<!-- Inspections due (S7, INV-28): everything failed, overdue or due within the reminder window, grouped
     by kind, overdue first. "Start a session" runs one kind over many items, such as a PAT day. -->
<script setup lang="ts">
import type { DueList } from '../../../../../shared/inspections'

const { t } = useT()
const { day } = useDates()
const { data, status, error, refresh } = await useAPI<DueList>('/api/inventory/inspections', { key: 'inventory:inspections' })
const { groups, kindItems } = useInspectionsDue(data)
const choosing = ref(false)
const kind = ref<string | undefined>()
const sessionFor = (id: string) => `/console/inventory/inspections/session?kind=${encodeURIComponent(id)}`
const actions = computed(() => kindItems.value.length ? [{ label: t('inventory.inspections.start'), icon: 'i-lucide-scan-barcode', onSelect: () => { choosing.value = true } }] : [])
</script>

<template>
  <PageFrame :title="t('inventory.navigation.inspections.label')">
    <template #primary>
      <PageActions
        v-if="actions.length"
        :actions="actions"
      />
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
            <RecordList :label="g.name">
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
    <UModal
      v-model:open="choosing"
      :title="t('inventory.inspections.start')"
    >
      <template #body>
        <UFormField :label="t('inventory.inspections.kind')">
          <USelect
            v-model="kind"
            :items="kindItems"
            :placeholder="t('inventory.inspections.kind-choose')"
          />
        </UFormField>
      </template>
      <template #footer>
        <UButton
          :label="t('inventory.inspections.start')"
          :disabled="!kind"
          :to="kind ? sessionFor(kind) : undefined"
        />
      </template>
    </UModal>
  </PageFrame>
</template>
