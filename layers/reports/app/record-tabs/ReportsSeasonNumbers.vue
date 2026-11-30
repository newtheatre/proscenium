<!-- The Numbers tab on a season (REP-18): Reports' Season at a glance (REP-25), by production. -->
<script setup lang="ts">
defineProps<{ recordId: string }>()
</script>

<template>
  <ReportRecordNumbers
    report="reports.season"
    :scope="`season:${recordId}`"
  />
</template>
