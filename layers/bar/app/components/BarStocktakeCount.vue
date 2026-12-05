<!-- Counting a stocktake: a line per item, counted in the unit people count in, with the open one
     weighed where the item has weights. The level shows beside it unless counts are blind. On a phone,
     one item a row with its fields under its name, for counting on the move. -->
<script setup lang="ts">
import type { CountEntry, StocktakeLine } from '../composables/useBarStocktakeCount'

const entries = defineModel<Record<string, CountEntry>>('entries', { required: true })
const props = defineProps<{ lines: StocktakeLine[], blind: boolean, workedText: (l: StocktakeLine) => string }>()
const emit = defineEmits<{ submit: [], takeOut: [line: StocktakeLine] }>()

const { t } = useT()
const { unitLabel, countWord, amount } = useStockAmounts()
// A signed amount: "−1.5 bottles (1,050 ml)".
const signedAmount = (l: StocktakeLine, quantity: number) => `${quantity < 0 ? '−' : ''}${amount(l, Math.abs(quantity))}`
const anyWeighable = computed(() => props.lines.some(l => l.weighable))
const columns = computed(() => [
  { accessorKey: 'name', header: t('bar.screens.stocktakes.item') },
  ...(props.blind ? [] : [{ id: 'level', header: t('bar.screens.stocktakes.level'), meta: figureColumn }]),
  { id: 'count', header: t('bar.screens.stocktakes.count') },
  ...(anyWeighable.value ? [{ id: 'weighed', header: t('bar.screens.stocktakes.weighed') }] : []),
  { id: 'total', header: t('bar.screens.stocktakes.total'), meta: figureColumn },
  { id: 'remove' },
])
</script>

<template>
  <UForm
    id="bar-stocktake-count"
    :state="entries"
    novalidate
    @submit="emit('submit')"
  >
    <PageSection
      :title="t('bar.screens.stocktakes.counting')"
      :description="[blind ? t('bar.screens.stocktakes.counting-blind') : t('bar.screens.stocktakes.counting-help'), anyWeighable ? t('bar.screens.stocktakes.counting-weighed') : ''].filter(Boolean).join(' ')"
    >
      <TableOrList
        :rows="lines"
        :columns="columns"
        :label="t('bar.screens.stocktakes.counting')"
        flush
      >
        <template #item="{ row: l }">
          <RecordListItem
            :name="l.name"
            :description="l.level === null ? undefined : t('bar.screens.stocktakes.level-is', { amount: signedAmount(l, l.level) })"
          >
            <IconButton
              icon="i-lucide-x"
              :label="t('bar.screens.stocktakes.take-out', { name: l.name })"
              @click="emit('takeOut', l)"
            />
            <template #below>
              <div
                v-if="entries[l.id]"
                class="space-y-2"
              >
                <UFieldGroup>
                  <FieldNumber
                    v-model="entries[l.id]!.count"
                    :min="0"
                    size="lg"
                    :step="l.countUnitSize === 1 ? 1 : 0.1"
                    :format-options="{ maximumFractionDigits: l.countUnitSize === 1 ? 0 : 2 }"
                    :aria-label="l.weighable ? t('bar.screens.stocktakes.full-of', { name: l.name }) : t('bar.screens.stocktakes.count-of', { name: l.name })"
                  />
                  <UBadge
                    color="neutral"
                    variant="outline"
                    size="lg"
                    :label="l.weighable ? t('bar.screens.stocktakes.full', { unit: countWord(l, 2) }) : countWord(l, 2)"
                  />
                </UFieldGroup>
                <UFormField
                  v-if="l.weighable"
                  :label="t('bar.screens.stocktakes.weighed')"
                >
                  <UFieldGroup>
                    <FieldNumber
                      v-model="entries[l.id]!.weighed"
                      :min="0"
                      size="lg"
                      :aria-label="t('bar.screens.stocktakes.weight-of', { name: l.name })"
                    />
                    <UBadge
                      color="neutral"
                      variant="outline"
                      size="lg"
                      :label="unitLabel('g')"
                    />
                  </UFieldGroup>
                </UFormField>
                <p
                  v-if="l.weighable && workedText(l)"
                  class="text-sm text-muted tabular-nums"
                >
                  {{ workedText(l) }}
                </p>
              </div>
            </template>
          </RecordListItem>
        </template>
        <template #name-cell="{ row }">
          <span class="font-medium">{{ row.original.name }}</span>
        </template>
        <template #level-cell="{ row }">
          <span class="tabular-nums">{{ row.original.level === null ? '' : signedAmount(row.original, row.original.level) }}</span>
        </template>
        <template #count-cell="{ row }">
          <UFieldGroup v-if="entries[row.original.id]">
            <FieldNumber
              v-model="entries[row.original.id]!.count"
              :min="0"
              :step="row.original.countUnitSize === 1 ? 1 : 0.1"
              :format-options="{ maximumFractionDigits: row.original.countUnitSize === 1 ? 0 : 2 }"
              :aria-label="row.original.weighable ? t('bar.screens.stocktakes.full-of', { name: row.original.name }) : t('bar.screens.stocktakes.count-of', { name: row.original.name })"
            />
            <UBadge
              color="neutral"
              variant="outline"
              size="lg"
              :label="row.original.weighable ? t('bar.screens.stocktakes.full', { unit: countWord(row.original, 2) }) : countWord(row.original, 2)"
            />
          </UFieldGroup>
        </template>
        <template #weighed-cell="{ row }">
          <UFieldGroup v-if="row.original.weighable && entries[row.original.id]">
            <FieldNumber
              v-model="entries[row.original.id]!.weighed"
              :min="0"
              :aria-label="t('bar.screens.stocktakes.weight-of', { name: row.original.name })"
            />
            <UBadge
              color="neutral"
              variant="outline"
              size="lg"
              :label="unitLabel('g')"
            />
          </UFieldGroup>
        </template>
        <template #total-cell="{ row }">
          <span class="text-sm tabular-nums">{{ workedText(row.original) }}</span>
        </template>
        <template #remove-cell="{ row }">
          <IconButton
            icon="i-lucide-x"
            :label="t('bar.screens.stocktakes.take-out', { name: row.original.name })"
            @click="emit('takeOut', row.original)"
          />
        </template>
      </TableOrList>
    </PageSection>
  </UForm>
</template>
