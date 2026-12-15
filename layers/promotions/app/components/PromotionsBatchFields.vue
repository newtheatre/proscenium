<!-- How many single-use codes to make, and an optional prefix printed before each, such as FLYER. -->
<script setup lang="ts">
const batch = defineModel<PromotionBatchForm>({ required: true })
const { t } = useT()
</script>

<template>
  <div class="flex flex-wrap gap-4">
    <UFormField
      :label="t('promotions.batch.count')"
      :help="t('promotions.batch.count-help')"
      name="count"
      required
    >
      <FieldNumber
        :model-value="batch.count ?? undefined"
        :min="1"
        :max="BATCH_MOST"
        class="w-36"
        @update:model-value="batch.count = $event ?? null"
      />
    </UFormField>
    <UFormField
      :label="t('promotions.batch.prefix')"
      :help="t('promotions.batch.prefix-help')"
      name="prefix"
    >
      <UInput
        v-model="batch.prefix"
        maxlength="12"
        autocomplete="off"
        class="w-40 uppercase"
      />
    </UFormField>
  </div>
</template>
