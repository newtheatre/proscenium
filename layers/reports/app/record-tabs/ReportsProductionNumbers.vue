<!-- The Numbers tab on a production (REP-18): Box office's Sales and attendance for its whole run. -->
<script setup lang="ts">
defineProps<{ recordId: string }>()
</script>

<template>
  <ReportRecordNumbers
    report="box-office.sales-and-attendance"
    :scope="`production:${recordId}`"
  />
</template>
