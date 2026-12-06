<!-- The console home card for a Gift Aid claim still in progress (FR-25, core.home-card). -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('fundraising.home-card.claims', { count: count ?? 0 }) }}
    </p>
    <UButton
      to="/console/fundraising/gift-aid/claims"
      :label="t('fundraising.home-card.claims-action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
