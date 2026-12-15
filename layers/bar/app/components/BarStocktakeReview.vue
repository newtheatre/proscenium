<!-- A stocktake's review: expected, counted, the difference and its value, and while it is submitted
     a reason for each line that differs. On a phone, one item a row with its reason under it. -->
<script setup lang="ts">
import type { StocktakeLine } from '../composables/useBarStocktakeCount'

const props = defineProps<{
  lines: StocktakeLine[]
  submitted: boolean
  reasons: { id: string, label: string }[]
  /** Why a line still needs its reason, once approving has asked for them. */
  reasonError: (l: StocktakeLine) => string | undefined
}>()
const emit = defineEmits<{ reason: [line: StocktakeLine, reasonTermId: string | null] }>()

const { t } = useT()
const { money } = await useMoney()
const { amount } = useStockAmounts()
const NONE = 'none'
const signedAmount = (l: StocktakeLine, quantity: number) => `${quantity < 0 ? '−' : ''}${amount(l, Math.abs(quantity))}`
const differs = (l: StocktakeLine) => l.counted !== null && l.expected !== null && l.counted !== l.expected
const reasonItems = computed(() => [{ value: NONE, label: t('bar.screens.stocktakes.no-reason') }, ...props.reasons.map(r => ({ value: r.id, label: r.label }))])
const reasonLabel = (termId: string | null) => props.reasons.find(r => r.id === termId)?.label ?? ''
const setReason = (l: StocktakeLine, value: string) => emit('reason', l, value === NONE ? null : value)
const columns = computed(() => [
  { accessorKey: 'name', header: t('bar.screens.stocktakes.item') },
  { id: 'expected', header: t('bar.screens.stocktakes.expected'), meta: figureColumn },
  { id: 'counted', header: t('bar.screens.stocktakes.counted'), meta: figureColumn },
  { id: 'difference', header: t('bar.screens.stocktakes.difference'), meta: figureColumn },
  { id: 'value', header: t('bar.screens.stocktakes.value'), meta: figureColumn },
  ...(props.submitted ? [{ id: 'reason', header: t('bar.screens.stocktakes.reason') }] : []),
])
</script>

<template>
  <TableOrList
    :rows="lines"
    :columns="columns"
    :label="t('bar.screens.stocktakes.review')"
    flush
  >
    <template #item="{ row: l }">
      <RecordListItem
        :name="l.name"
        :description="[l.expected === null ? null : t('bar.screens.stocktakes.expected-is', { amount: signedAmount(l, l.expected) }), l.counted === null ? null : t('bar.screens.stocktakes.counted-is', { amount: signedAmount(l, l.counted) })].filter(Boolean).join(' · ')"
      >
        <span class="text-right text-sm">
          <span
            v-if="differs(l)"
            :class="['block tabular-nums', l.counted! < l.expected! ? 'text-error' : 'text-success']"
          >{{ l.counted! > l.expected! ? '+' : '' }}{{ signedAmount(l, l.counted! - l.expected!) }}</span>
          <span
            v-else
            class="block text-muted"
          >{{ t('bar.screens.stocktakes.matches') }}</span>
          <span
            v-if="l.varianceValueMinor"
            class="block tabular-nums text-muted"
          >{{ money(l.varianceValueMinor) }}</span>
        </span>
        <template
          v-if="differs(l)"
          #below
        >
          <UFormField
            v-if="submitted"
            :label="t('bar.screens.stocktakes.reason-for', { name: l.name })"
            :name="`reason-${l.id}`"
            :error="reasonError(l)"
            :ui="{ label: 'sr-only' }"
          >
            <USelectMenu
              :model-value="l.reasonTermId ?? NONE"
              :items="reasonItems"
              value-key="value"
              @update:model-value="v => setReason(l, v as string)"
            />
          </UFormField>
          <p
            v-else-if="l.reasonTermId"
            class="text-sm text-muted"
          >
            {{ reasonLabel(l.reasonTermId) }}
          </p>
        </template>
      </RecordListItem>
    </template>
    <template #name-cell="{ row }">
      <span class="font-medium">{{ row.original.name }}</span>
      <span
        v-if="!submitted && row.original.reasonTermId"
        class="block text-sm text-muted"
      >{{ reasonLabel(row.original.reasonTermId) }}</span>
    </template>
    <template #expected-cell="{ row }">
      <span class="tabular-nums">{{ row.original.expected === null ? '' : signedAmount(row.original, row.original.expected) }}</span>
    </template>
    <template #counted-cell="{ row }">
      <span class="tabular-nums">{{ row.original.counted === null ? '' : signedAmount(row.original, row.original.counted) }}</span>
    </template>
    <template #difference-cell="{ row }">
      <span
        v-if="differs(row.original)"
        :class="['tabular-nums', row.original.counted! < row.original.expected! ? 'text-error' : 'text-success']"
      >{{ row.original.counted! > row.original.expected! ? '+' : '' }}{{ signedAmount(row.original, row.original.counted! - row.original.expected!) }}</span>
      <span
        v-else
        class="text-muted"
      >{{ t('bar.screens.stocktakes.matches') }}</span>
    </template>
    <template #value-cell="{ row }">
      <span class="tabular-nums">{{ row.original.varianceValueMinor ? money(row.original.varianceValueMinor) : '' }}</span>
    </template>
    <template #reason-cell="{ row }">
      <UFormField
        v-if="differs(row.original)"
        :label="t('bar.screens.stocktakes.reason-for', { name: row.original.name })"
        :name="`reason-${row.original.id}`"
        :error="reasonError(row.original)"
        :ui="{ label: 'sr-only' }"
      >
        <USelectMenu
          :model-value="row.original.reasonTermId ?? NONE"
          :items="reasonItems"
          class="min-w-40"
          value-key="value"
          @update:model-value="v => setReason(row.original, v as string)"
        />
      </UFormField>
    </template>
  </TableOrList>
</template>
