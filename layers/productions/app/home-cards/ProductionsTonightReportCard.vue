<!-- PD-34: tonight's card for a show report still to write (core.home-card); left off the home while the count is nought. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('productions.home-cards.tonight-report', { count: count ?? 0 }) }}
    </p>
    <UButton
      to="/live/show-report"
      :label="t('productions.home-cards.tonight-report-action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
