<!-- A festival day's timetable (P2, FE-02), its address /festival/<slug>/<date>. -->
<script setup lang="ts">
const route = useRoute()
</script>

<template>
  <FestivalDay
    :slug="String(route.params.slug)"
    :date="String(route.params.date)"
  />
</template>
