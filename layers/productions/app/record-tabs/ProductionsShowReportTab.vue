<!-- The show report in a performance's Reports tab (S6, UI-48): the same report as its own page shows. -->
<script setup lang="ts">
defineProps<{ recordId: string }>()
</script>

<template>
  <ProductionsShowReport :performance-id="recordId" />
</template>
