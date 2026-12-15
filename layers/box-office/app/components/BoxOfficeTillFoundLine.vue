<!-- One ticket of a booking found at the till: picked to split, retyped while reserved, or shown as it is. -->
<script setup lang="ts">
import { injectTillFound, type TillOrderLine } from '../composables/useTillFound'

/** `n`: the ticket's place in the booking, counted from one, for its label. */
defineProps<{ line: TillOrderLine, n: number, locked: boolean }>()

const { t } = useT()
const { money } = await useMoney()
const { order, busy, rows, removeLine, typesFor, retype, splitting, picked, togglePicked } = injectTillFound()
const lineFree = (line: TillOrderLine) => (line.free ? t(`box-office.screens.panel.free.${line.free}`) : null)
</script>

<template>
  <li
    v-if="order"
    class="flex items-center justify-between gap-2 text-sm"
  >
    <UCheckbox
      v-if="splitting"
      :model-value="picked.includes(line.id)"
      :label="`${line.ticketType}, ${money(line.amountMinor, order.currency)}`"
      :disabled="locked || busy"
      @update:model-value="(on: boolean | 'indeterminate') => togglePicked(line.id, on)"
    />
    <USelect
      v-else-if="order.state === 'reserved' && !line.free && rows.length > 0"
      :model-value="line.ticketTypeId"
      :items="typesFor(line)"
      class="min-w-0 flex-1"
      :disabled="locked || busy"
      :aria-label="t('box-office.screens.panel.type', { n: n })"
      @update:model-value="(value: string) => retype(line, value)"
    />
    <span
      v-else
      class="flex flex-wrap items-center gap-2"
    >
      {{ line.ticketType }}
      <UBadge
        v-if="line.id === order.scannedLineId && order.lines.length > 1"
        color="neutral"
        variant="outline"
        size="sm"
        :label="t('box-office.screens.panel.scanned')"
      />
      <UBadge
        v-if="lineFree(line)"
        color="info"
        variant="subtle"
        size="sm"
        :label="lineFree(line)!"
      />
    </span>
    <span class="flex shrink-0 items-center gap-2">
      <span v-if="line.admittedAt">{{ t('box-office.screens.panel.admitted') }}</span>
      <span class="tabular-nums">{{ money(line.amountMinor, order.currency) }}</span>
      <IconButton
        v-if="order.state === 'reserved' && order.lines.length > 1"
        icon="i-lucide-x"
        size="xs"
        :label="t('box-office.screens.panel.remove', { type: line.ticketType })"
        :disabled="locked || busy"
        @click="removeLine(line)"
      />
    </span>
  </li>
</template>
