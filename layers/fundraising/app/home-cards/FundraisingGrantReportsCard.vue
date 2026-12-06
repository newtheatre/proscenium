<!-- The console home card for reports owed to funders, overdue or due soon (GR6, core.home-card). -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('fundraising.home-card.grant-reports', { count: count ?? 0 }) }}
    </p>
    <UButton
      to="/console/fundraising/grants"
      :label="t('fundraising.home-card.grant-reports-action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
