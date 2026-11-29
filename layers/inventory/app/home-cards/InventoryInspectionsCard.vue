<!-- The console home card (S16, core.home-card): Inspections due by the end of this month, overdue ones included. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('inventory.home-card.inspections', { count: count ?? 0 }) }}
    </p>
    <UButton
      to="/console/inventory/inspections"
      :label="t('inventory.home-card.inspections-action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
