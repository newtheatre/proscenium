<!-- The requirements a person must meet, chosen from what the switched-on modules offer
     (`requirements.choices` on the server). A label is an i18n key or the source's own words. -->
<script setup lang="ts">
const model = defineModel<string[]>({ required: true })
const props = defineProps<{ choices: { value: string, label: string }[], placeholder?: string }>()
const { t, te } = useT()
const said = (label: string) => te(label) ? t(label) : label
const items = computed(() => props.choices.map(c => ({ value: c.value, label: said(c.label) })))
</script>

<template>
  <USelectMenu
    v-model="model"
    :items="items"
    value-key="value"
    multiple
    :placeholder="placeholder ?? t('core.requirements.none')"
  />
</template>
