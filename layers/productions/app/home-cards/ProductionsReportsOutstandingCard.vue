<!-- PD-34: the console home card for show reports still to submit (core.home-card); left off the home while the count is nought. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('productions.home-cards.reports-outstanding', { count: count ?? 0 }) }}
    </p>
    <UButton
      to="/console/programme/show-reports"
      :label="t('productions.home-cards.reports-outstanding-action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
