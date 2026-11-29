<!-- The console home card for training records that lapse in the next 30 days. -->
<script setup lang="ts">
const props = defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <TrainingCountCard
    :text="t('training.home-card.lapsing', { count: props.count ?? 0 })"
    to="/console/training/people?view=lapsing"
    :action="t('training.home-card.lapsing-action')"
  />
</template>
