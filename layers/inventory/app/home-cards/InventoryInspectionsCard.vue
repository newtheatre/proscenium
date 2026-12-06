<!-- The console home card (S16, core.home-card): Inspections due by the end of this month, overdue ones included. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('inventory.home-card.inspections', { count: count ?? 0 })"
    to="/console/inventory/inspections"
    :action="t('inventory.home-card.inspections-action')"
  />
</template>
