<!-- Console home while access scheme applications or changes wait for a decision (core.home-card),
     so a reviewer sees them without opening the queue. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    icon="i-lucide-accessibility"
    :text="t('core.access-scheme-waiting-card.title', { count: count ?? 0 })"
    :description="t('core.access-scheme-waiting-card.description')"
    to="/console/people/access-scheme"
    :action="t('core.access-scheme-waiting-card.action')"
  />
</template>
