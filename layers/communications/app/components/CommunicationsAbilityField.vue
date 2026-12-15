<!-- An ability chosen from the site's, by what it lets someone do (Communications review, U2), for
     the source "Everyone who can do something". Each is named as the role editor names it. -->
<script setup lang="ts">
const model = defineModel<string | null>({ required: true })
const { t, te } = useT()
const { data } = await useAPI<{ catalogue: { name: string, module: string, label: string }[] }>('/api/core/roles', { key: 'core:roles' })
const items = computed(() => (data.value?.catalogue ?? [])
  .map(a => ({ value: a.name, label: te(a.label) ? t(a.label) : a.name, description: a.module }))
  .sort((x, y) => x.label.localeCompare(y.label)))
const picked = computed({
  get: () => model.value ?? undefined,
  set: (v: string | undefined) => { model.value = v ?? null },
})
</script>

<template>
  <USelectMenu
    v-model="picked"
    :items="items"
    value-key="value"
    :placeholder="t('communications.sources.ability-choose')"
  />
</template>
