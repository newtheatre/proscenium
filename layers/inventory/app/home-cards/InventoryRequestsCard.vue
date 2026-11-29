<!-- The console home card (S16, core.home-card): Loan requests waiting for a decision. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('inventory.home-card.requests', { count: count ?? 0 }) }}
    </p>
    <UButton
      to="/console/inventory/loans"
      :label="t('inventory.home-card.requests-action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
