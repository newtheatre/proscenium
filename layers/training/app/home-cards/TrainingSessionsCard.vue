<!-- The console home card for sessions whose attendance is still to be marked. -->
<script setup lang="ts">
const props = defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <TrainingCountCard
    :text="t('training.home-card.sessions', { count: props.count ?? 0 })"
    to="/console/training/sessions?view=unmarked"
    :action="t('training.home-card.sessions-action')"
  />
</template>
