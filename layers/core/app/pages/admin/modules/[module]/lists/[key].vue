<script setup lang="ts">
// One of a module's lists, on its Lists tab: the terms a picker in that module offers.
const { t } = useT()
const route = useRoute()
const module = computed(() => String(route.params.module))
</script>

<template>
  <VocabularyTerms
    :list-key="String(route.params.key)"
    :trail="[{ label: t('core.lists.lists'), to: `/admin/modules/${module}/lists` }]"
  />
</template>
