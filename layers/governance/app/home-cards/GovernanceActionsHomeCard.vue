<!-- Overdue actions (GV-29): open actions past their date in the bodies whose meetings the person runs. -->
<script setup lang="ts">
const props = defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <GovernanceHomeCardBody
    :text="t('governance.home-cards.actions', { count: props.count ?? 0 })"
    to="/console/governance/actions"
    :action="t('governance.home-cards.actions-action')"
  />
</template>
