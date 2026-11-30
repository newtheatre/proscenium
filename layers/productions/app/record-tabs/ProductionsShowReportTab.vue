<!-- The Show report tab on a performance's page (S6): the same report as its own page shows. -->
<script setup lang="ts">
defineProps<{ recordId: string }>()
</script>

<template>
  <ProductionsShowReport :performance-id="recordId" />
</template>
