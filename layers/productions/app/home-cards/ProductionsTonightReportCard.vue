<!-- PD-34: tonight's card for a show report still to write (core.home-card); left off the home while the count is nought. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('productions.home-cards.tonight-report', { count: count ?? 0 })"
    to="/live/show-report"
    :action="t('productions.home-cards.tonight-report-action')"
  />
</template>
