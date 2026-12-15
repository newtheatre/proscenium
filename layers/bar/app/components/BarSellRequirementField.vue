<!-- The outlet's sell requirement (BAR-23): one requirement from the switched-on sources, or none. A
     requirement whose module is off is kept, and the field says it is not checked until it is on. -->
<script setup lang="ts">
const model = defineModel<string>({ required: true })
const props = defineProps<{ choices: { options: { value: string, label: string }[], labels: Record<string, string> } }>()
const { t, te } = useT()
const said = (label: string) => te(label) ? t(label) : label
const NONE = 'none'
const items = computed(() => {
  const offered = props.choices.options.map(o => ({ value: o.value, label: said(o.label) }))
  const kept = model.value !== NONE && !offered.some(o => o.value === model.value) ? [{ value: model.value, label: said(props.choices.labels[model.value] ?? model.value) }] : []
  return [{ value: NONE, label: t('bar.screens.outlets.requirement-none') }, ...offered, ...kept]
})
const off = computed(() => model.value !== NONE && !props.choices.options.some(o => o.value === model.value))
</script>

<template>
  <UFormField
    :label="t('bar.screens.outlets.requirement')"
    :help="off ? t('bar.screens.outlets.requirement-off') : t('bar.screens.outlets.requirement-help')"
    name="sellRequirement"
  >
    <USelectMenu
      v-model="model"
      :items="items"
      value-key="value"
    />
  </UFormField>
</template>
