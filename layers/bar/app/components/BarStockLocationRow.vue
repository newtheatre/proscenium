<!-- A stock location in set-up: where it sits, and its actions. -->
<script setup lang="ts">
import type { StockLocation } from '../composables/useBarStockSetup'

defineProps<{ location: StockLocation, place?: string, muted?: boolean }>()
const emit = defineEmits<{ edit: [], active: [active: boolean] }>()

const { t } = useT()
</script>

<template>
  <RecordListItem
    :name="location.name"
    :description="place"
    :muted="muted"
  >
    <RowActions
      :label="t('bar.screens.stock.location-actions', { name: location.name })"
      :items="[
        { label: t('bar.screens.stock.edit-location'), icon: 'i-lucide-pencil', onSelect: () => emit('edit') },
        location.active
          ? { label: t('bar.screens.stock.retire-location'), icon: 'i-lucide-archive', onSelect: () => emit('active', false) }
          : { label: t('bar.screens.stock.restore-location'), icon: 'i-lucide-archive-restore', onSelect: () => emit('active', true) },
      ]"
    />
  </RecordListItem>
</template>
