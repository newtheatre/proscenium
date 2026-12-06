<!-- The bar till's size window: the second press for a product sold in more than one size. -->
<script setup lang="ts">
import type { Item, Tile } from '../composables/useBarTillCatalogue'

const tile = defineModel<Tile | null>('tile', { required: true })
const emit = defineEmits<{ pick: [item: Item] }>()

const { t } = useT()
const { money } = await useMoney()
function pick(i: Item) {
  tile.value = null
  emit('pick', i)
}
</script>

<template>
  <UModal
    :open="!!tile"
    :title="tile?.name"
    :description="t('bar.desk.pick-size')"
    @update:open="v => { if (!v) tile = null }"
  >
    <template #body>
      <div class="grid gap-2 sm:grid-cols-2">
        <UButton
          v-for="i in tile?.items ?? []"
          :key="i.variantId"
          color="neutral"
          variant="outline"
          size="xl"
          block
          class="min-h-14 justify-between"
          @click="pick(i)"
        >
          <span>{{ i.variant }}</span>
          <span class="tabular-nums">{{ money(i.amountMinor) }}</span>
        </UButton>
      </div>
    </template>
  </UModal>
</template>
