<!-- A pass's own prices, each with who can buy it and the tickets it is offered instead of; at least
     one stays. Part of the pass's form: each field is named `prices.<n>.<key>` for its problems. -->
<script setup lang="ts">
const prices = defineModel<PassPriceForm[]>({ required: true })
defineProps<{ who: { value: string, label: string }[], instead: { value: string, label: string }[] }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <div
      v-for="(price, i) in prices"
      :key="price.id ?? `new-${i}`"
      class="flex flex-wrap items-start gap-2"
    >
      <UFormField
        :label="t('box-office.passes.field.price-name')"
        :name="`prices.${i}.name`"
        :ui="{ label: i ? 'sr-only' : '' }"
        class="w-44"
      >
        <UInput
          v-model="price.name"
          maxlength="60"
        />
      </UFormField>
      <UFormField
        :label="t('box-office.passes.field.price-amount')"
        :name="`prices.${i}.amountMinor`"
        :ui="{ label: i ? 'sr-only' : '' }"
        class="w-28"
      >
        <FieldMoney
          v-model="price.amountMinor"
          :steppers="false"
        />
      </UFormField>
      <UFormField
        v-if="who.length"
        :label="t('box-office.passes.field.price-who')"
        :name="`prices.${i}.requirementRefs`"
        :ui="{ label: i ? 'sr-only' : '' }"
        class="min-w-0 flex-1 basis-40"
      >
        <USelectMenu
          v-model="price.requirementRefs"
          :items="who"
          :placeholder="t('box-office.passes.field.price-anyone')"
          :search-input="false"
          value-key="value"
          multiple
        />
      </UFormField>
      <UFormField
        v-if="instead.length"
        :label="t('box-office.passes.field.price-instead')"
        :name="`prices.${i}.insteadOf`"
        :ui="{ label: i ? 'sr-only' : '' }"
        class="min-w-0 flex-1 basis-40"
      >
        <USelectMenu
          v-model="price.insteadOf"
          :items="instead"
          :placeholder="t('box-office.passes.field.price-instead-none')"
          :search-input="false"
          value-key="value"
          multiple
        />
      </UFormField>
      <IconButton
        v-if="prices.length > 1"
        icon="i-lucide-x"
        :class="i ? '' : 'mt-6'"
        :label="price.name ? t('box-office.passes.field.price-remove', { name: price.name }) : t('box-office.passes.field.price-remove-new')"
        @click="prices.splice(i, 1)"
      />
    </div>
    <UButton
      :label="t('box-office.passes.field.price-add')"
      icon="i-lucide-plus"
      color="neutral"
      variant="outline"
      size="sm"
      @click="prices.push(blankPassPrice())"
    />
  </div>
</template>
