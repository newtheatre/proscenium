<!-- What a promotion takes off: the kind of reduction, then the figures that kind needs (a percentage,
     an amount, or a multi-buy's group and what is free or its price). -->
<script setup lang="ts">
import { PROMOTION_LIMITS } from '../../shared/promotion-checks'

const form = defineModel<PromotionForm>({ required: true })
const { t } = useT()
const EFFECTS: PromotionEffect[] = ['percent_off', 'amount_off', 'set_price', 'multi_buy', 'basket_amount_off']
const effectItems = computed(() => EFFECTS.map(value => ({ value, label: t(`promotions.effect.${value}`) })))
const multiBuyItems = computed(() => [{ value: 'free', label: t('promotions.field.multi-buy-free') }, { value: 'price', label: t('promotions.field.multi-buy-price') }])
</script>

<template>
  <UFormField
    :label="t('promotions.field.effect')"
    name="effect"
  >
    <USelect
      v-model="form.effect"
      :items="effectItems"
      class="w-72"
    />
  </UFormField>
  <UFormField
    v-if="form.effect === 'percent_off'"
    :label="t('promotions.field.percent')"
    name="value"
    required
  >
    <FieldNumber
      v-model="form.percent"
      :min="1"
      :max="100"
      :format-options="{ maximumFractionDigits: 2 }"
    />
  </UFormField>
  <template v-else-if="form.effect === 'multi_buy'">
    <div class="flex flex-wrap gap-4">
      <UFormField
        :label="t('promotions.field.buy')"
        :help="t('promotions.field.buy-help')"
        name="buyQuantity"
        required
      >
        <FieldNumber
          :model-value="form.buyQuantity ?? undefined"
          :min="2"
          :max="PROMOTION_LIMITS.group"
          @update:model-value="form.buyQuantity = $event ?? null"
        />
      </UFormField>
      <UFormField
        :label="t('promotions.field.multi-buy')"
        name="multiBuy"
      >
        <USelect
          v-model="form.multiBuy"
          :items="multiBuyItems"
          class="w-56"
        />
      </UFormField>
    </div>
    <UFormField
      v-if="form.multiBuy === 'free'"
      :label="t('promotions.field.free')"
      :help="t('promotions.field.free-help')"
      name="freeQuantity"
      required
    >
      <FieldNumber
        :model-value="form.freeQuantity ?? undefined"
        :min="1"
        :max="PROMOTION_LIMITS.group - 1"
        @update:model-value="form.freeQuantity = $event ?? null"
      />
    </UFormField>
    <UFormField
      v-else
      :label="t('promotions.field.group-price')"
      name="value"
      required
    >
      <FieldMoney
        v-model="form.amount"
        :steppers="false"
        class="w-32"
      />
    </UFormField>
  </template>
  <template v-else>
    <UFormField
      :label="t(`promotions.field.amount.${form.effect}`)"
      name="value"
      required
    >
      <FieldMoney
        v-model="form.amount"
        :steppers="false"
        class="w-32"
      />
    </UFormField>
    <UFormField
      v-if="form.effect === 'basket_amount_off'"
      :label="t('promotions.field.min-spend')"
      :help="t('promotions.field.min-spend-help')"
      name="minSpendMinor"
    >
      <FieldMoney
        v-model="form.minSpend"
        :steppers="false"
        class="w-32"
      />
    </UFormField>
  </template>
</template>
