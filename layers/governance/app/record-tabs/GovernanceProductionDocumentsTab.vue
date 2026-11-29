<!-- A production's Documents tab (core.record-tab; GV-16), such as its risk assessment. -->
<script setup lang="ts">
defineProps<{ recordId: string }>()
</script>

<template>
  <GovernanceRecordDocuments
    record-type="core.production"
    :record-id="recordId"
  />
</template>
