<!-- The console home card for a Gift Aid claim still in progress (FR-25, core.home-card). -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('fundraising.home-card.claims', { count: count ?? 0 })"
    to="/console/fundraising/gift-aid/claims"
    :action="t('fundraising.home-card.claims-action')"
  />
</template>
