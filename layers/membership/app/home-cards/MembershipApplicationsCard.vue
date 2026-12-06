<!-- The console home card for applications waiting on staff (tab 4, core.home-card). -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('membership.screens.home-card.applications', { count: count ?? 0 })"
    to="/console/membership#waiting"
    :action="t('membership.screens.home-card.applications-action')"
  />
</template>
