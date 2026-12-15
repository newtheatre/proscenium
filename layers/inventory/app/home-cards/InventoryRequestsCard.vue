<!-- The console home card (S16, core.home-card): Loan requests waiting for a decision. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('inventory.home-card.requests', { count: count ?? 0 })"
    to="/console/inventory/loans"
    :action="t('inventory.home-card.requests-action')"
  />
</template>
