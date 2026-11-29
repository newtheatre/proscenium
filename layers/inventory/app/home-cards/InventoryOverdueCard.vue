<!-- The console home card (S16, core.home-card): Loans out past their due-back day, for whoever works the kit desk. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('inventory.home-card.overdue', { count: count ?? 0 }) }}
    </p>
    <UButton
      to="/console/inventory/loans?tab=overdue"
      :label="t('inventory.home-card.overdue-action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
