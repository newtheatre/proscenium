<!-- The console home card for reports owed to funders, overdue or due soon (GR6, core.home-card). -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('fundraising.home-card.grant-reports', { count: count ?? 0 })"
    to="/console/fundraising/grants"
    :action="t('fundraising.home-card.grant-reports-action')"
  />
</template>
