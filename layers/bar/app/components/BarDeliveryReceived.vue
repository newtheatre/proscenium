<!-- A received delivery: its record, final. Where it went, who brought it and who received it, and what
     arrived on each line, with any labels still due a fresh look. -->
<script setup lang="ts">
import type { LabelDue } from './BarLabelsDue.vue'
import type { DeliveryItem, DeliveryLine } from '../composables/useBarDelivery'

const props = defineProps<{
  delivery: { supplier: string | null, supplierRef: string | null, receivedBy: string | null, lines: DeliveryLine[] }
  items: DeliveryItem[]
  location: string
  labelsDue: LabelDue[]
}>()
const emit = defineEmits<{ check: [due: LabelDue] }>()

const { t } = useT()
const { money } = await useMoney()
const { itemOf, arriving } = useBarDeliveryItems(() => props.items)
</script>

<template>
  <FactStrip
    :facts="[
      { label: t('bar.screens.deliveries.location'), value: location },
      { label: t('bar.screens.deliveries.supplier'), value: delivery.supplier ?? t('bar.screens.deliveries.no-supplier') },
      ...(delivery.supplierRef ? [{ label: t('bar.screens.deliveries.note-number'), value: delivery.supplierRef }] : []),
      { label: t('bar.screens.deliveries.received-by'), value: delivery.receivedBy ?? '' },
    ]"
  />
  <BarLabelsDue
    v-if="labelsDue.length"
    :due="labelsDue"
    @check="due => emit('check', due)"
  />
  <RecordList :label="t('bar.screens.deliveries.lines')">
    <RecordListItem
      v-for="l in delivery.lines"
      :key="l.stockItemId"
      :name="itemOf(l.stockItemId)?.name ?? ''"
      :description="l.packCostMinor !== null ? t('bar.screens.deliveries.cost-each', { amount: money(l.packCostMinor), pack: itemOf(l.stockItemId)?.packName ?? '' }) : undefined"
    >
      <span class="text-sm tabular-nums">{{ arriving(l) }}</span>
    </RecordListItem>
  </RecordList>
  <p class="text-sm text-muted">
    {{ t('bar.screens.deliveries.final') }}
  </p>
</template>
