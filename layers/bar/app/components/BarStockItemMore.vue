<!-- The stock item window's "More" fields, folded away: what one counted thing holds, the reorder
     level, and the full and empty weights of something weighed at a count. -->
<script setup lang="ts">
const countUnitSize = defineModel<number | null>('countUnitSize', { required: true })
const reorderLevel = defineModel<number | null>('reorderLevel', { required: true })
const weighed = defineModel<boolean>('weighed', { required: true })
const fullWeightG = defineModel<number | null>('fullWeightG', { required: true })
const emptyWeightG = defineModel<number | null>('emptyWeightG', { required: true })
defineProps<{ baseUnit: StockUnit, countPlaceholder: string, countPreview: string }>()

const { t } = useT()
</script>

<template>
  <UCollapsible>
    <UButton
      color="neutral"
      variant="link"
      trailing-icon="i-lucide-chevron-down"
      :label="t('bar.screens.stock.more')"
    />
    <template #content>
      <div class="space-y-4 pt-2">
        <UFormField
          :label="t('bar.screens.stock.count-unit')"
          :help="[t('bar.screens.stock.count-unit-help'), countPreview].filter(Boolean).join(' ')"
          name="countUnitSize"
        >
          <UFieldGroup>
            <FieldNumber
              v-model="countUnitSize"
              :min="1"
              :placeholder="countPlaceholder"
            />
            <UBadge
              color="neutral"
              variant="outline"
              size="lg"
              :label="t(`bar.screens.stock.units.${baseUnit}`)"
            />
          </UFieldGroup>
        </UFormField>
        <UFormField
          :label="t('bar.screens.stock.reorder')"
          :help="t('bar.screens.stock.reorder-help')"
          name="reorderLevel"
        >
          <UFieldGroup>
            <FieldNumber
              v-model="reorderLevel"
              :min="0"
            />
            <UBadge
              color="neutral"
              variant="outline"
              size="lg"
              :label="t(`bar.screens.stock.units.${baseUnit}`)"
            />
          </UFieldGroup>
        </UFormField>
        <UCheckbox
          v-model="weighed"
          :label="t('bar.screens.stock.weighed')"
          :description="t('bar.screens.stock.weighed-help')"
        />
        <template v-if="weighed">
          <UFormField
            :label="t('bar.screens.stock.full-weight')"
            name="fullWeightG"
            required
          >
            <UFieldGroup>
              <FieldNumber
                v-model="fullWeightG"
                :min="1"
              />
              <UBadge
                color="neutral"
                variant="outline"
                size="lg"
                :label="t('bar.screens.stock.units.g')"
              />
            </UFieldGroup>
          </UFormField>
          <UFormField
            :label="t('bar.screens.stock.empty-weight')"
            name="emptyWeightG"
            required
          >
            <UFieldGroup>
              <FieldNumber
                v-model="emptyWeightG"
                :min="0"
              />
              <UBadge
                color="neutral"
                variant="outline"
                size="lg"
                :label="t('bar.screens.stock.units.g')"
              />
            </UFieldGroup>
          </UFormField>
        </template>
      </div>
    </template>
  </UCollapsible>
</template>
