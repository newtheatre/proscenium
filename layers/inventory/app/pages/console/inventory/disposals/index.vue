<!-- Disposals (S9, INV-38, INV-39): proposals waiting for a second person, and approved ones waiting
     to be marked done once the kit has gone. Nobody approves their own (D2). -->
<script setup lang="ts">
import type { DisposalList } from '../../../../../shared/disposals'

const { t } = useT()
const { money } = useMoneyText()
const { data, status, error, refresh } = await useAPI<DisposalList>('/api/inventory/disposals', { key: 'inventory:disposals' })
const { refusal, busy, describe, decide, finish } = useDisposals(refresh)
const waiting = computed(() => (data.value?.disposals ?? []).filter(d => d.state === 'proposed'))
const approved = computed(() => (data.value?.disposals ?? []).filter(d => d.state === 'approved'))
const sections = computed(() => [
  { id: 'proposed', title: t('inventory.disposals.waiting'), rows: waiting.value },
  { id: 'approved', title: t('inventory.disposals.approved'), rows: approved.value },
].filter(s => s.rows.length))
</script>

<template>
  <PageFrame
    :title="t('inventory.navigation.disposals.label')"
    :description="data && data.approveAbove > 0 ? t('inventory.disposals.approve-above', { value: money(data.approveAbove, data.currency) }) : t('inventory.disposals.every-one')"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div class="space-y-6">
        <RefusalNotice :refusal="refusal" />
        <EmptyState
          v-if="!sections.length"
          icon="i-lucide-archive"
          :title="t('inventory.disposals.none')"
        />
        <PageSection
          v-for="s in sections"
          :key="s.id"
          :title="s.title"
        >
          <RecordList
            flush
            :label="s.title"
          >
            <RecordListItem
              v-for="d in s.rows"
              :key="d.id"
              :to="`/console/inventory/items/${d.itemId}`"
              icon="i-lucide-archive-x"
              :name="`${d.tag} · ${d.name}`"
              :description="`${d.department} · ${describe(d)}`"
            >
              <template #trailing>
                <InventoryDisposalButtons
                  class="max-sm:hidden"
                  :disposal="d"
                  :busy="busy"
                  @decide="decide(d.id, $event)"
                  @finish="finish(d.id)"
                />
              </template>
              <template #below>
                <InventoryDisposalButtons
                  class="sm:hidden"
                  :disposal="d"
                  :busy="busy"
                  @decide="decide(d.id, $event)"
                  @finish="finish(d.id)"
                />
              </template>
            </RecordListItem>
          </RecordList>
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
