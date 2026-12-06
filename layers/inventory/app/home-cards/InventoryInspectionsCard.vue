<!-- The console home card (S16, core.home-card): inspections overdue, failed or due soon, as the Inspections list counts them. -->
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
