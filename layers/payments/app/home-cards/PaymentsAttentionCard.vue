<!-- The console home card for payments that need someone to settle them (core.home-card). -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('payments.screens.home-card.attention', { count: count ?? 0 })"
    to="/console/payments/attention"
    :action="t('payments.screens.home-card.attention-action')"
  />
</template>
