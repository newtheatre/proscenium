<!-- Blocks other modules add to an engagement's page (part 4), each a global component from a layer's
     app/engagement-panels given the panel's data. A name nobody answers to is left out. -->
<script setup lang="ts">
const props = defineProps<{ engagementId: string }>()
const { t } = useT()
const { vueApp } = useNuxtApp()
const { data } = await useAPI<{ panels: { id: string, label: string, component: string, data: unknown }[] }>(() => `/api/companies/engagements/${props.engagementId}/panels`, { key: `companies:panels:${props.engagementId}` })
const shown = computed(() => (data.value?.panels ?? []).flatMap((p) => {
  const component = vueApp.component(p.component)
  return component ? [{ ...p, component }] : []
}))
</script>

<template>
  <PageSection
    v-for="p in shown"
    :key="p.id"
    :title="t(p.label)"
  >
    <component
      :is="p.component"
      :data="p.data"
    />
  </PageSection>
</template>
