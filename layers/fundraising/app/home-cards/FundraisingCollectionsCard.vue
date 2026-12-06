<!-- The console home card for collections waiting for a second counter (SD3, core.home-card). -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('fundraising.home-card.collections', { count: count ?? 0 }) }}
    </p>
    <UButton
      to="/console/fundraising/collections"
      :label="t('fundraising.home-card.collections-action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
