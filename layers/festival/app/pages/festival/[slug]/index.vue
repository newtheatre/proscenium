<!-- A festival's home (P1, FE-11). Before announcement only previewers see it, with a banner (TT-1). -->
<script setup lang="ts">
const route = useRoute()
</script>

<template>
  <FestivalHome :slug="String(route.params.slug)" />
</template>
