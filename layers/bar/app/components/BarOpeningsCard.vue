<!-- The console home card for openings left open past bar.openings.close-after that the task could not
     close, because a payment is in hand or a floating tab is open (BAR-21); absent otherwise. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('bar.screens.openings-card.held', { count: count ?? 0 }) }}
    </p>
    <UButton
      to="/console/bar/sales"
      :label="t('bar.screens.openings-card.action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
