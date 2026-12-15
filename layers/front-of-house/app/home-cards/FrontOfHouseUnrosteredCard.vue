<!-- The console home card for coming performances with no rota yet (core.home-card); left off the
     home while every one has shifts. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('front-of-house.home-card.unrostered', { count: count ?? 0 })"
    to="/console/front-of-house/rota?unfilled=1"
    :action="t('front-of-house.home-card.unrostered-action')"
  />
</template>
