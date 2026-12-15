<!-- PD-34: the console home card for show reports still to submit (core.home-card); left off the home while the count is nought. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('productions.home-cards.reports-outstanding', { count: count ?? 0 })"
    to="/console/programme/show-reports"
    :action="t('productions.home-cards.reports-outstanding-action')"
  />
</template>
