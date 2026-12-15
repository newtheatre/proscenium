<!-- A production's Messages tab (COM-21). -->
<script setup lang="ts">
defineProps<{ recordId: string }>()
</script>

<template>
  <CommunicationsRecordMessages
    about="production"
    :record-id="recordId"
  />
</template>
