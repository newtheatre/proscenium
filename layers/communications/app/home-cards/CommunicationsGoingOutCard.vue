<!-- The console home card for notices scheduled or on their way (core.home-card). -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('communications.home-cards.going-out', { count: count ?? 0 })"
    to="/console/communications/notices"
    :action="t('communications.home-cards.going-out-action')"
  />
</template>
