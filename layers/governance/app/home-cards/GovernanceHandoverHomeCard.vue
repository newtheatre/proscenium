<!-- Your handover (GV-20): packs waiting on the person, to write as outgoing holder or to receive. -->
<script setup lang="ts">
const props = defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <GovernanceHomeCardBody
    :text="t('governance.home-cards.handover', { count: props.count ?? 0 })"
    to="/console/governance/handover"
    :action="t('governance.home-cards.handover-action')"
  />
</template>
