<!-- The codes a code promotion starts from: codes typed here, each with its own limit, then its
     batches of single-use codes (a saved promotion) or a first batch to make with it (a new one). -->
<script setup lang="ts">
import { PROMOTION_LIMITS } from '../../shared/promotion-checks'

const form = defineModel<PromotionForm>({ required: true })
defineProps<{ saved?: { id: string, batches: PromotionCodeBatch[] } }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const addCode = () => form.value.codes.push({ code: '', maxUses: null })
</script>

<template>
  <UFormField
    :label="t('promotions.field.codes')"
    :help="t('promotions.field.code-help')"
    name="codes"
    required
  >
    <div class="space-y-2">
      <div
        v-for="(c, i) in form.codes"
        :key="c.id ?? i"
        class="flex flex-wrap items-center gap-2"
      >
        <UInput
          v-model="c.code"
          :maxlength="PROMOTION_LIMITS.codeLongest"
          autocomplete="off"
          class="w-48 uppercase"
          :aria-label="t('promotions.field.code')"
        />
        <FieldNumber
          :model-value="c.maxUses ?? undefined"
          :min="1"
          :placeholder="t('promotions.field.code-uses')"
          class="w-36"
          :aria-label="t('promotions.field.code-uses')"
          @update:model-value="c.maxUses = $event ?? null"
        />
        <IconButton
          v-if="form.codes.length > 1"
          icon="i-lucide-x"
          :label="t('promotions.field.remove-code', { code: c.code || '…' })"
          @click="form.codes.splice(i, 1)"
        />
      </div>
      <UButton
        :label="t('promotions.field.add-code')"
        icon="i-lucide-plus"
        color="neutral"
        variant="link"
        class="px-0"
        @click="addCode"
      />
    </div>
  </UFormField>
  <UFormField
    v-if="saved"
    :label="t('promotions.batch.title')"
    :help="t('promotions.batch.help')"
  >
    <PromotionsCodeBatches
      :promotion-id="saved.id"
      :batches="saved.batches"
      @changed="emit('changed')"
    />
  </UFormField>
  <div
    v-else
    class="space-y-3"
  >
    <UCheckbox
      :model-value="!!form.batch"
      :label="t('promotions.batch.with-new')"
      :description="t('promotions.batch.help')"
      @update:model-value="form.batch = $event ? blankBatch() : null"
    />
    <PromotionsBatchFields
      v-if="form.batch"
      v-model="form.batch"
    />
  </div>
</template>
