<!-- The console home card for certificates and declarations waiting for this person to check (E8, TR-52). -->
<script setup lang="ts">
const props = defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <TrainingCountCard
    :text="t('training.home-card.evidence', { count: props.count ?? 0 })"
    to="/console/training/evidence"
    :action="t('training.home-card.evidence-action')"
  />
</template>
