<!-- The Tasks tab on a production (S2): the same list the team works from in its workspace. -->
<script setup lang="ts">
defineProps<{ recordId: string }>()
</script>

<template>
  <ProductionsTasks :production-id="recordId" />
</template>
