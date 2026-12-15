<!-- A performance's Messages tab (COM-21). -->
<script setup lang="ts">
defineProps<{ recordId: string }>()
</script>

<template>
  <CommunicationsRecordMessages
    about="performance"
    :record-id="recordId"
  />
</template>
