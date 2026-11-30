<!-- The console home card for notices scheduled or on their way (core.home-card). -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('communications.home-cards.going-out', { count: count ?? 0 }) }}
    </p>
    <UButton
      to="/console/communications/notices"
      :label="t('communications.home-cards.going-out-action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
