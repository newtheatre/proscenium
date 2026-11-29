<!-- The Rights tab on a production (S4): the same licences the leads see in the workspace. -->
<script setup lang="ts">
defineProps<{ recordId: string }>()
</script>

<template>
  <ProductionsRights :production-id="recordId" />
</template>
