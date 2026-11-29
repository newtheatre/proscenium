<!-- Documents due (GV-20): the person's documents lapsed or within the review warning. -->
<script setup lang="ts">
const props = defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <GovernanceHomeCardBody
    :text="t('governance.home-cards.documents', { count: props.count ?? 0 })"
    to="/console/governance/documents"
    :action="t('governance.home-cards.documents-action')"
  />
</template>
