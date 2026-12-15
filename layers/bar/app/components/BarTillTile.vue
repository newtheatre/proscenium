<!-- One product on the bar till: its name, price, stock, age check and what the customer avoids, and
     how many are in the sale, large enough to read across the bar. -->
<script setup lang="ts">
import type { Tone } from '../composables/useBarTillAllergens'
import type { Tile } from '../composables/useBarTillCatalogue'

/** What the panel knows of a tile in this sale: its price, how many are in it, allergens, stock and a refusal. */
export interface TileFacts { price: string, inSale: number, mark: { tone: Tone, text: string, icon: string } | null, stock: 'low' | 'out' | null, barred: boolean }

defineProps<TileFacts & { tile: Tile, locked: boolean, large?: boolean, ageCheck: { enabled: boolean, challengeAge: number } }>()
const emit = defineEmits<{ press: [] }>()

const { t } = useT()
const RINGS: Record<Tone, string> = { error: 'ring-2 ring-error', warning: 'ring-2 ring-warning', neutral: 'ring-2 ring-warning', success: '' }
const MARK_TEXT: Record<Tone, string> = { error: 'text-error', warning: 'text-warning', neutral: 'text-warning', success: '' }
</script>

<template>
  <div class="relative h-full">
    <UButton
      color="neutral"
      variant="outline"
      block
      class="h-full flex-col items-stretch gap-1 text-start"
      :class="[large ? 'min-h-20 xl:min-h-24 xl:text-lg' : 'min-h-16', inSale ? 'bg-elevated' : '', RINGS[mark?.tone ?? 'success']]"
      :disabled="locked || barred"
      :aria-haspopup="tile.items.length > 1 || tile.choices ? 'dialog' : undefined"
      :title="tile.name"
      @click="emit('press')"
    >
      <span class="line-clamp-2 font-medium break-words">{{ tile.name }}</span>
      <span
        v-if="mark"
        class="flex items-start gap-1 text-xs font-medium"
        :class="MARK_TEXT[mark.tone]"
      >
        <UIcon
          :name="mark.icon"
          class="mt-px size-3.5 shrink-0"
        />
        <span class="line-clamp-2 min-w-0 break-words">{{ mark.text }}</span>
      </span>
      <span class="mt-auto flex items-center gap-2 text-sm font-normal text-muted">
        <span class="whitespace-nowrap tabular-nums">{{ tile.items.length > 1 ? t('bar.desk.from', { amount: price }) : price }}</span>
        <span
          v-if="barred"
          class="ms-auto inline-flex items-center gap-1 text-xs font-medium text-error"
        >
          <UIcon
            name="i-lucide-ban"
            class="size-3.5"
          />{{ t('bar.desk.refused.tile') }}
        </span>
        <template v-else>
          <span
            v-if="stock"
            class="shrink-0 text-xs font-semibold"
            :class="stock === 'out' ? 'text-error' : 'text-warning'"
          >{{ stock === 'out' ? t('bar.desk.stock.out') : t('bar.desk.stock.low') }}</span>
          <UIcon
            v-if="tile.items.length > 1 || tile.choices"
            name="i-lucide-ellipsis"
            class="ms-auto size-4 shrink-0"
          /><span
            v-if="tile.items.length > 1 || tile.choices"
            class="sr-only"
          >{{ tile.items.length > 1 ? t('bar.desk.sizes', { count: tile.items.length }) : t('bar.desk.choose') }}</span>
          <span
            v-if="tile.ageRestricted && ageCheck.enabled"
            class="shrink-0 text-xs font-semibold text-warning tabular-nums"
            :class="tile.items.length > 1 || tile.choices ? '' : 'ms-auto'"
          ><span aria-hidden="true">{{ ageCheck.challengeAge }}+</span><span class="sr-only">{{ t('bar.desk.age-check') }}</span></span>
        </template>
      </span>
    </UButton>
    <span
      v-if="inSale > 0"
      class="pointer-events-none absolute -end-1.5 -top-1.5 flex h-7 min-w-7 items-center justify-center rounded-full bg-primary px-1.5 text-sm font-semibold text-inverted tabular-nums shadow-sm"
    ><span aria-hidden="true">{{ inSale }}</span><span class="sr-only">{{ t('bar.desk.in-sale', { count: inSale }) }}</span></span>
  </div>
</template>
