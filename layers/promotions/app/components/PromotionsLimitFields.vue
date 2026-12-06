<!-- How far a promotion goes: uses in all, a sale and a person, what counts as a use, whether it
     combines with others, and a note for staff. An offer on the whole sale has no per-item limits. -->
<script setup lang="ts">
import { PROMOTION_LIMITS } from '../../shared/promotion-checks'

const form = defineModel<PromotionForm>({ required: true })
const { t } = useT()
const perItem = computed(() => form.value.effect !== 'basket_amount_off')
const countByItems = computed(() => (['item', 'sale'] as const).map(value => ({ value, label: t(`promotions.count-by.${value}`) })))
</script>

<template>
  <div class="flex flex-wrap gap-4">
    <UFormField
      :label="t('promotions.field.max-uses')"
      :help="t(`promotions.field.max-uses-help.${form.countBy}`)"
      name="maxUses"
    >
      <FieldNumber
        :model-value="form.maxUses ?? undefined"
        :min="1"
        @update:model-value="form.maxUses = $event ?? null"
      />
    </UFormField>
    <UFormField
      v-if="perItem"
      :label="t('promotions.field.per-sale')"
      :help="t('promotions.field.per-sale-help')"
      name="maxPerSale"
    >
      <FieldNumber
        :model-value="form.maxPerSale ?? undefined"
        :min="1"
        @update:model-value="form.maxPerSale = $event ?? null"
      />
    </UFormField>
    <UFormField
      v-if="form.trigger !== 'staff'"
      :label="t('promotions.field.per-person')"
      :help="t('promotions.field.per-person-help')"
      name="maxPerPerson"
    >
      <FieldNumber
        :model-value="form.maxPerPerson ?? undefined"
        :min="1"
        :max="PROMOTION_LIMITS.perPerson"
        @update:model-value="form.maxPerPerson = $event ?? null"
      />
    </UFormField>
  </div>
  <UFormField
    v-if="perItem"
    :label="t('promotions.field.count-by')"
    name="countBy"
  >
    <USelect
      v-model="form.countBy"
      :items="countByItems"
      class="w-56"
    />
  </UFormField>
  <UFormField
    v-if="perItem"
    name="combines"
  >
    <UCheckbox
      v-model="form.combines"
      :label="t('promotions.field.combines')"
      :description="t('promotions.field.combines-help')"
    />
  </UFormField>
  <UFormField
    :label="t('promotions.field.note')"
    :help="t('promotions.field.note-help')"
    name="note"
  >
    <UInput
      v-model="form.note"
      :maxlength="PROMOTION_LIMITS.note"
      class="w-80"
    />
  </UFormField>
</template>
