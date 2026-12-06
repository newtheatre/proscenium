<!-- A stock item in set-up: its pack and label, whether it is low, how much there is, and its actions. -->
<script setup lang="ts">
import type { StockSetupItem } from '../composables/useBarStockSetup'

defineProps<{ item: StockSetupItem, description: string, canAllergens: boolean, muted?: boolean }>()
const emit = defineEmits<{ edit: [], check: [], active: [active: boolean] }>()

const { t } = useT()
const { amount } = useStockAmounts()
</script>

<template>
  <RecordListItem
    :name="item.name"
    :description="description"
    :muted="muted"
  >
    <div class="flex shrink-0 items-center gap-2">
      <StatusBadge
        v-if="item.active && item.low"
        tone="warning"
        :label="t('bar.screens.stock.low')"
      />
      <span class="text-sm tabular-nums">{{ amount(item, item.total) }}</span>
      <RowActions
        :label="t('bar.screens.stock.item-actions', { name: item.name })"
        :items="[
          { label: t('bar.screens.stock.edit-item'), icon: 'i-lucide-pencil', onSelect: () => emit('edit') },
          ...(canAllergens ? [{ label: t('bar.screens.product.check-label'), icon: 'i-lucide-clipboard-check', onSelect: () => emit('check') }] : []),
          item.active
            ? { label: t('bar.screens.stock.retire-item'), icon: 'i-lucide-archive', onSelect: () => emit('active', false) }
            : { label: t('bar.screens.stock.restore-item'), icon: 'i-lucide-archive-restore', onSelect: () => emit('active', true) },
        ]"
      />
    </div>
  </RecordListItem>
</template>
