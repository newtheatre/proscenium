<!-- The console home card (S16, core.home-card): Loans out past their due-back day, for whoever works the kit desk. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('inventory.home-card.overdue', { count: count ?? 0 })"
    to="/console/inventory/loans?tab=overdue"
    :action="t('inventory.home-card.overdue-action')"
  />
</template>
