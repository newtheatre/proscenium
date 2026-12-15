<!-- An item's faults (S2): open ones first, each opening its page for a lead; anyone who may report
     adds another from here. -->
<script setup lang="ts">
import type { ItemPage } from '../../shared/items'

const props = defineProps<{ page: ItemPage }>()
const { t } = useT()
const { badge, describe } = useFaultWords()
const report = computed(() => `/console/inventory/faults/new?item=${encodeURIComponent(props.page.item.id)}`)
</script>

<template>
  <div class="max-w-2xl space-y-4">
    <EmptyState
      v-if="!page.faults.length"
      icon="i-lucide-badge-check"
      :title="t('inventory.item.no-faults')"
      :action="page.reporting ? { label: t('inventory.fault.report'), icon: 'i-lucide-triangle-alert', to: report } : undefined"
    />
    <RecordList
      v-else
      :label="t('inventory.item.tab.faults')"
    >
      <RecordListItem
        v-for="f in page.faults"
        :key="f.id"
        :to="page.managing ? `/console/inventory/faults/${f.id}` : undefined"
        icon="i-lucide-triangle-alert"
        :name="t(`inventory.fault-states.${f.state}`)"
        :description="describe(f)"
        :muted="f.state !== 'open'"
      >
        <StatusBadge
          v-if="f.state === 'open'"
          :tone="badge(f).tone"
          :label="badge(f).label"
        />
      </RecordListItem>
    </RecordList>
  </div>
</template>
