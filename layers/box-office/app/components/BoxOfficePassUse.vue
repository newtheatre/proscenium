<!-- How a pass is used: how often at each show, entries in all, who can use its code, and booking
     before it is paid for, turning up without booking and checking who qualifies each time. -->
<script setup lang="ts">
const form = defineModel<PassTypeForm>({ required: true })
const { t } = useT()
const perShowItems = computed(() => (['once', 'any'] as const).map(value => ({ value, label: t(`box-office.passes.per-show.${value}`), description: t(`box-office.passes.per-show.${value}-help`) })))
const holderItems = computed(() => (['auto', 'named', 'open'] as const).map(value => ({ value, label: t(`box-office.passes.holder.${value}`) })))
</script>

<template>
  <UFormField
    :label="t('box-office.passes.field.per-show')"
    name="perShow"
  >
    <URadioGroup
      v-model="form.perShow"
      :items="perShowItems"
    />
  </UFormField>
  <UFormField
    :label="t('box-office.passes.field.uses')"
    :help="t('box-office.passes.field.uses-help')"
    name="uses"
  >
    <FieldNumber
      :model-value="form.uses ?? undefined"
      :min="1"
      @update:model-value="form.uses = $event ?? null"
    />
  </UFormField>
  <UFormField
    :label="t('box-office.passes.field.holder')"
    name="holder"
  >
    <USelect
      v-model="form.holder"
      :items="holderItems"
    />
  </UFormField>
  <UFormField name="reserveUnpaid">
    <UCheckbox
      v-model="form.reserveUnpaid"
      :label="t('box-office.passes.field.reserve-unpaid')"
      :description="t('box-office.passes.field.reserve-unpaid-help')"
    />
  </UFormField>
  <UFormField name="bookAhead">
    <UCheckbox
      v-model="form.bookAhead"
      :label="t('box-office.passes.field.book-ahead')"
      :description="t('box-office.passes.field.book-ahead-help')"
    />
  </UFormField>
  <UFormField name="recheck">
    <UCheckbox
      v-model="form.recheck"
      :label="t('box-office.passes.field.recheck')"
      :description="t('box-office.passes.field.recheck-help')"
    />
  </UFormField>
</template>
