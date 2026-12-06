<!-- A draft delivery's lines. Items are added from a searchable list, several at once: ticking adds a
     line, unticking takes it off. On a phone, one item a row with its fields under its name. -->
<script setup lang="ts">
import type { DeliveryItem, DeliveryLine } from '../composables/useBarDelivery'

const lines = defineModel<DeliveryLine[]>('lines', { required: true })
const props = defineProps<{ items: DeliveryItem[] }>()

const { t } = useT()
const { money } = await useMoney()
const { itemOf, arriving } = useBarDeliveryItems(() => props.items)
const itemChoices = computed(() => props.items.map(i => ({ value: i.id, label: i.name })))
const onDelivery = computed(() => lines.value.map(l => l.stockItemId))
function pick(itemIds: string[]) {
  const kept = lines.value.filter(l => itemIds.includes(l.stockItemId))
  const added = itemIds.filter(i => !kept.some(l => l.stockItemId === i)).map(stockItemId => ({ stockItemId, packs: 1, looseUnits: 0, packCostMinor: null }))
  lines.value = [...kept, ...added]
}
const removeLine = (itemId: string) => { lines.value = lines.value.filter(l => l.stockItemId !== itemId) }
const nameOf = (itemId: string) => itemOf(itemId)?.name ?? ''
const usualCost = (itemId: string) => itemOf(itemId)?.costMinor != null ? money(itemOf(itemId)!.costMinor!) : undefined
const columns = computed(() => [
  { id: 'item', header: t('bar.screens.deliveries.item') },
  { id: 'packs', header: t('bar.screens.deliveries.packs') },
  { id: 'loose', header: t('bar.screens.deliveries.loose') },
  { id: 'cost', header: t('bar.screens.deliveries.pack-cost') },
  { id: 'arriving', header: t('bar.screens.deliveries.arriving'), meta: figureColumn },
  { id: 'remove' },
])
</script>

<template>
  <PageSection
    :title="t('bar.screens.deliveries.lines')"
    :description="t('bar.screens.deliveries.lines-help')"
  >
    <template #actions>
      <USelectMenu
        :model-value="onDelivery"
        :items="itemChoices"
        value-key="value"
        multiple
        icon="i-lucide-plus"
        :search-input="{ placeholder: t('bar.screens.deliveries.find-item') }"
        :aria-label="t('bar.screens.deliveries.add-item')"
        class="min-w-48"
        @update:model-value="pick"
      >
        <template #default>
          {{ t('bar.screens.deliveries.add-item') }}
        </template>
      </USelectMenu>
    </template>
    <p
      v-if="!lines.length"
      class="text-sm text-muted"
    >
      {{ t('bar.screens.deliveries.no-lines') }}
    </p>
    <TableOrList
      v-else
      :rows="lines"
      :columns="columns"
      :label="t('bar.screens.deliveries.lines')"
      flush
    >
      <template #item="{ row: l }">
        <RecordListItem
          :name="nameOf(l.stockItemId)"
          :description="arriving(l)"
        >
          <IconButton
            icon="i-lucide-x"
            :label="t('bar.screens.deliveries.remove', { name: nameOf(l.stockItemId) })"
            @click="removeLine(l.stockItemId)"
          />
          <template #below>
            <div class="grid grid-cols-2 gap-3">
              <UFormField :label="t('bar.screens.deliveries.packs')">
                <UFieldGroup>
                  <FieldNumber
                    v-model="l.packs"
                    :min="0"
                    size="lg"
                    :aria-label="t('bar.screens.deliveries.packs-of', { name: nameOf(l.stockItemId) })"
                  />
                  <UBadge
                    color="neutral"
                    variant="outline"
                    size="lg"
                    :label="itemOf(l.stockItemId)?.packName ?? ''"
                  />
                </UFieldGroup>
              </UFormField>
              <UFormField :label="t('bar.screens.deliveries.loose')">
                <UFieldGroup>
                  <FieldNumber
                    v-model="l.looseUnits"
                    :min="0"
                    size="lg"
                    :aria-label="t('bar.screens.deliveries.loose-of', { name: nameOf(l.stockItemId) })"
                  />
                  <UBadge
                    color="neutral"
                    variant="outline"
                    size="lg"
                    :label="t(`bar.screens.stock.units.${itemOf(l.stockItemId)?.baseUnit ?? 'each'}`)"
                  />
                </UFieldGroup>
              </UFormField>
              <UFormField
                :label="t('bar.screens.deliveries.pack-cost')"
                class="col-span-2"
              >
                <FieldMoney
                  v-model="l.packCostMinor"
                  :steppers="false"
                  :placeholder="usualCost(l.stockItemId)"
                  :aria-label="t('bar.screens.deliveries.cost-of', { name: nameOf(l.stockItemId) })"
                />
              </UFormField>
            </div>
          </template>
        </RecordListItem>
      </template>
      <template #item-cell="{ row }">
        <span class="font-medium">{{ itemOf(row.original.stockItemId)?.name }}</span>
      </template>
      <template #packs-cell="{ row }">
        <UFieldGroup>
          <FieldNumber
            v-model="row.original.packs"
            :min="0"
            :aria-label="t('bar.screens.deliveries.packs-of', { name: nameOf(row.original.stockItemId) })"
          />
          <UBadge
            color="neutral"
            variant="outline"
            size="lg"
            :label="itemOf(row.original.stockItemId)?.packName ?? ''"
          />
        </UFieldGroup>
      </template>
      <template #loose-cell="{ row }">
        <UFieldGroup>
          <FieldNumber
            v-model="row.original.looseUnits"
            :min="0"
            :aria-label="t('bar.screens.deliveries.loose-of', { name: nameOf(row.original.stockItemId) })"
          />
          <UBadge
            color="neutral"
            variant="outline"
            size="lg"
            :label="t(`bar.screens.stock.units.${itemOf(row.original.stockItemId)?.baseUnit ?? 'each'}`)"
          />
        </UFieldGroup>
      </template>
      <template #cost-cell="{ row }">
        <FieldMoney
          v-model="row.original.packCostMinor"
          :steppers="false"
          :placeholder="usualCost(row.original.stockItemId)"
          :aria-label="t('bar.screens.deliveries.cost-of', { name: nameOf(row.original.stockItemId) })"
        />
      </template>
      <template #arriving-cell="{ row }">
        <span class="tabular-nums">{{ arriving(row.original) }}</span>
      </template>
      <template #remove-cell="{ row }">
        <IconButton
          icon="i-lucide-x"
          :label="t('bar.screens.deliveries.remove', { name: nameOf(row.original.stockItemId) })"
          @click="removeLine(row.original.stockItemId)"
        />
      </template>
    </TableOrList>
  </PageSection>
</template>
