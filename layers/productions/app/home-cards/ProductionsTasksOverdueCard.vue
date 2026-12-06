<!-- PD-34: the console home card for tasks past their due date (core.home-card); left off the home while the count is nought. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('productions.home-cards.tasks-overdue', { count: count ?? 0 })"
    to="/console/programme/productions"
    :action="t('productions.home-cards.tasks-overdue-action')"
  />
</template>
