<!-- How an item moved, newest first: a line for each movement, with where, when and who. -->
<script setup lang="ts">
import type { StockLevelItem, StockMovement, StockPlace } from '../composables/useBarStockLevels'

const history = defineModel<{ item: StockLevelItem, rows: StockMovement[] } | null>('history', { required: true })
const props = defineProps<{ locations: StockPlace[] }>()

const { t } = useT()
const { dateTime } = useDates()
const { amount } = useBarStockLevelWords()
const locationName = (id: string) => props.locations.find(l => l.id === id)?.name ?? ''
const kindLabel = (k: string) => t(`bar.screens.stock-levels.kinds.${k}`)
</script>

<template>
  <USlideover
    :open="!!history"
    :title="history ? t('bar.screens.stock-levels.history-title', { name: history.item.name }) : ''"
    @update:open="v => { if (!v) history = null }"
  >
    <template #body>
      <p
        v-if="history && !history.rows.length"
        class="text-sm text-muted"
      >
        {{ t('bar.screens.stock-levels.no-history') }}
      </p>
      <RecordList
        v-else-if="history"
        :label="t('bar.screens.stock-levels.history-title', { name: history.item.name })"
      >
        <RecordListItem
          v-for="m in history.rows"
          :key="m.id"
          :name="`${kindLabel(m.kind)} · ${locationName(m.locationId)}`"
          :description="[dateTime(m.at), m.reason, m.by].filter(Boolean).join(' · ')"
        >
          <span :class="['text-sm tabular-nums', m.quantity < 0 ? 'text-error' : 'text-success']">{{ m.quantity > 0 ? '+' : '−' }}{{ amount(history.item, Math.abs(m.quantity)) }}</span>
        </RecordListItem>
      </RecordList>
    </template>
  </USlideover>
</template>
