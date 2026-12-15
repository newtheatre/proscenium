<!-- Handover pack in the console (screens, "Handover pack"). The main action follows the state: Mark
     ready for the outgoing holder, Mark as received for the incoming one. -->
<script setup lang="ts">
definePageMeta({ layout: 'console' })

const { t } = useT()
const route = useRoute()
const trail = [{ label: t('governance.navigation.handover.label'), to: '/console/governance/handover' }]
</script>

<template>
  <GovernanceHandoverRecord
    :id="String(route.params.id)"
    :trail="trail"
  />
</template>
