<!-- The console home card for refunds waiting for someone who may approve them (core.home-card). -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('payments.screens.home-card.refunds', { count: count ?? 0 })"
    to="/console/payments/refunds"
    :action="t('payments.screens.home-card.refunds-action')"
  />
</template>
