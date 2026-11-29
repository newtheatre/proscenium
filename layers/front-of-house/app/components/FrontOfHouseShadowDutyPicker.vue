<!-- FH-51: the duty a Training activity step counts shadowed shifts on, in the course editor. -->
<script setup lang="ts">
const params = defineModel<Record<string, unknown>>({ default: () => ({}) })
const { t } = useT()
const { data } = await useAPI<{ duties: { id: string, name: string }[] }>('/api/front-of-house/choices', { key: 'front-of-house:choices' })
const items = computed(() => (data.value?.duties ?? []).map(d => ({ value: d.id, label: d.name })))
const dutyId = computed({
  get: () => typeof params.value.dutyId === 'string' ? params.value.dutyId : undefined,
  set: (v) => { params.value = { dutyId: v } },
})
</script>

<template>
  <UFormField
    name="dutyId"
    :label="t('front-of-house.step-source.duty')"
    required
  >
    <USelectMenu
      v-model="dutyId"
      :items="items"
      value-key="value"
    />
  </UFormField>
</template>
