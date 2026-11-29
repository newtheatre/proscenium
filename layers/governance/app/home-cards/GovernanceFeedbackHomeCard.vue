<!-- Feedback waiting (GV-20): new reports, for those who triage them. -->
<script setup lang="ts">
const props = defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <GovernanceHomeCardBody
    :text="t('governance.home-cards.feedback', { count: props.count ?? 0 })"
    to="/console/governance/feedback"
    :action="t('governance.home-cards.feedback-action')"
  />
</template>
