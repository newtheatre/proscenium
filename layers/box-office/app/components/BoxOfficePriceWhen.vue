<!-- When a change of price takes effect: now, or from a moment set ahead, such as the end of an
     early-bird offer. The earliest moment offered is read when "later" is picked, not when the page
     opened, so a page left open does not offer a time already past. -->
<script setup lang="ts">
const takes = defineModel<'now' | 'later'>('takes', { required: true })
const from = defineModel<number | null>('from', { required: true })
const { t } = useT()
const whens = computed(() => (['now', 'later'] as const).map(value => ({ value, label: t(`box-office.setup.prices.when.${value}`) })))
const soon = ref<number | undefined>()
watch(takes, (now) => {
  if (now === 'later') soon.value = Date.now()
}, { immediate: true })
</script>

<template>
  <UFormField :label="t('box-office.setup.prices.when.label')">
    <URadioGroup
      v-model="takes"
      orientation="horizontal"
      variant="table"
      :items="whens"
    />
  </UFormField>
  <UFormField
    v-if="takes === 'later'"
    name="from"
    :label="t('box-office.setup.prices.when.from')"
    :help="t('box-office.setup.prices.when.from-help')"
    required
  >
    <FieldDateTime
      v-model="from"
      :min="soon"
    />
  </UFormField>
</template>
