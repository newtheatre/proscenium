<!-- A pass's name and description and what it covers: chosen shows, a season, or everything between
     two dates. Part of the pass's form, whose fields are named for the body it sends. -->
<script setup lang="ts">
const form = defineModel<PassTypeForm>({ required: true })
defineProps<{ productions: { value: string, label: string }[], seasons: { value: string, label: string }[] }>()
const { t } = useT()
const coversItems = computed(() => (['productions', 'season', 'dates'] as const).map(value => ({ value, label: t(`box-office.passes.covers.${value}`) })))
</script>

<template>
  <UFormField
    :label="t('box-office.passes.field.name')"
    name="name"
    required
  >
    <UInput
      v-model="form.name"
      maxlength="80"
      class="w-80"
    />
  </UFormField>
  <UFormField
    :label="t('box-office.passes.field.description')"
    :help="t('box-office.passes.field.description-help')"
    name="description"
  >
    <UTextarea
      v-model="form.description"
      :rows="2"
      maxlength="600"
      autoresize
    />
  </UFormField>

  <UFormField
    :label="t('box-office.passes.field.covers')"
    name="covers"
  >
    <USelect
      v-model="form.covers"
      :items="coversItems"
      class="w-72"
    />
  </UFormField>
  <UFormField
    v-if="form.covers === 'productions'"
    :label="t('box-office.passes.field.productions')"
    name="productionIds"
    required
  >
    <USelectMenu
      v-model="form.productionIds"
      :items="productions"
      :placeholder="t('box-office.passes.field.productions-placeholder')"
      value-key="value"
      multiple
    />
  </UFormField>
  <UFormField
    v-else-if="form.covers === 'season'"
    :label="t('box-office.passes.field.season')"
    name="seasonId"
    required
  >
    <USelectMenu
      v-model="form.seasonId"
      :items="seasons"
      :placeholder="t('box-office.passes.field.season-placeholder')"
      value-key="value"
      class="w-72"
    />
  </UFormField>
  <div
    v-else
    class="flex flex-wrap gap-4"
  >
    <UFormField
      :label="t('box-office.passes.field.covers-from')"
      name="coversFrom"
      required
    >
      <FieldDateTime v-model="form.coversFrom" />
    </UFormField>
    <UFormField
      :label="t('box-office.passes.field.covers-until')"
      name="coversUntil"
      required
    >
      <FieldDateTime v-model="form.coversUntil" />
    </UFormField>
  </div>
</template>
