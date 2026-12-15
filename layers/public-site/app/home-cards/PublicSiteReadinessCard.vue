<!-- The Admin overview's card while site readiness has items outstanding (core.home-card). -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('public-site.readiness.card.line', { count: count ?? 0 })"
    to="/admin/site-readiness"
    :action="t('public-site.readiness.card.action')"
  />
</template>
