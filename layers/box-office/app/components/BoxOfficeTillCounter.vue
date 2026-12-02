<!-- The till's counter (till proposal, 17 November): a tile for each kind of ticket in each part of the
     house, adding one a press; the receipt's steppers take them off again. -->
<script setup lang="ts">
import { tillKey, injectTillCounter } from '../composables/useTillCounter'

/** `labelledBy`: the walk-up heading, which names the tiles when the house has one part. */
defineProps<{ labelledBy: string, locked: boolean }>()

const { t } = useT()
const { money } = await useMoney()
const { bands, quantities, takenIn, addOne } = injectTillCounter()
</script>

<template>
  <div
    v-for="b in bands"
    :key="b.bandId"
    class="space-y-2"
  >
    <div
      v-if="bands.length > 1"
      class="flex items-center justify-between gap-2"
    >
      <h4 class="text-sm font-semibold text-muted">
        {{ b.band }}
      </h4>
      <UBadge
        color="neutral"
        variant="outline"
        :label="t('box-office.screens.panel.left', { count: b.free })"
      />
    </div>
    <div
      class="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4"
      role="group"
      :aria-label="bands.length > 1 ? b.band : undefined"
      :aria-labelledby="bands.length > 1 ? undefined : labelledBy"
    >
      <UChip
        v-for="row in b.rows"
        :key="tillKey(row)"
        :show="(quantities[tillKey(row)] ?? 0) > 0"
        :text="quantities[tillKey(row)]"
        size="3xl"
        inset
        :ui="{ root: 'block h-full' }"
      >
        <UButton
          color="neutral"
          variant="outline"
          block
          class="h-full min-h-16 flex-col items-stretch justify-between gap-1 text-start"
          :class="(quantities[tillKey(row)] ?? 0) > 0 ? 'bg-elevated' : ''"
          :disabled="locked || takenIn(b.bandId) >= b.free"
          @click="addOne(row)"
        >
          <span class="flex items-start justify-between gap-2 font-medium">
            <span class="min-w-0 break-words">{{ row.ticketType }}<span
              v-if="bands.length > 1"
              class="sr-only"
            > {{ t('box-office.screens.panel.tile-band', { band: b.band }) }}</span></span>
            <UIcon
              v-if="row.holder"
              name="i-lucide-id-card"
              class="size-4 shrink-0 text-muted"
            />
          </span>
          <span class="text-sm font-normal text-muted tabular-nums">
            {{ money(row.amountMinor) }}
          </span>
          <span class="sr-only">{{ t('box-office.screens.panel.tile-add') }}</span>
        </UButton>
      </UChip>
    </div>
  </div>
</template>
