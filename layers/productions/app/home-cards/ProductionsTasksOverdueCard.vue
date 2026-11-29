<!-- PD-34: the console home card for tasks past their due date (core.home-card); left off the home while the count is nought. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('productions.home-cards.tasks-overdue', { count: count ?? 0 }) }}
    </p>
    <UButton
      to="/console/programme/productions"
      :label="t('productions.home-cards.tasks-overdue-action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
