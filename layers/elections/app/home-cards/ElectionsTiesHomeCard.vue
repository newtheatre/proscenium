<!-- Officials' "Ties to resolve" card (EL-34, C5): contests whose count waits for a lot, and where to draw it. -->
<script setup lang="ts">
const props = defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('elections.home.ties', { count: props.count ?? 0 })"
    :description="t('elections.home.ties-help')"
    to="/console/elections"
    :action="t('elections.home.ties-action')"
  />
</template>
