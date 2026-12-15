<!-- The console home card for collections waiting for a second counter (SD3, core.home-card). -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('fundraising.home-card.collections', { count: count ?? 0 })"
    to="/console/fundraising/collections"
    :action="t('fundraising.home-card.collections-action')"
  />
</template>
