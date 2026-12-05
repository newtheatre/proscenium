<!-- One of the dates and sums the Invoices and Bills lists share, for a row of either. -->
<script setup lang="ts">
const props = defineProps<{
  row: { issueOn: string | null, dueOn: string | null, totalMinor: number, allocatedMinor: number, state: string, currency: string }
  column: 'issued' | 'due' | 'total' | 'owed'
}>()
const { day } = useDates()
const text = useInvoiceText()
const dated = computed(() => props.column === 'issued' ? props.row.issueOn : props.row.dueOn)
</script>

<template>
  <span
    v-if="column === 'total' || (column === 'owed' && row.state === 'open')"
    class="tabular-nums"
  >{{ text.money(column === 'total' ? row.totalMinor : row.totalMinor - row.allocatedMinor, row.currency) }}</span>
  <template v-else-if="column === 'issued' || column === 'due'">
    {{ dated ? day(dated) : '' }}
  </template>
</template>
