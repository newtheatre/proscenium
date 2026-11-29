<!-- The site's front page on a festival site (P8, TT-10): the current festival's home, its days linked
     to /events. -->
<script setup lang="ts">
const current = await useCurrentFestival()
const slug = computed(() => current.value.festival?.slug)
</script>

<template>
  <FestivalHome
    v-if="slug"
    :slug="slug"
    :day-link="day => `/events?day=${day}`"
  />
</template>
