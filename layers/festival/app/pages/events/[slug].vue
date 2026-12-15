<!-- An event (P10, TT-11): the production page at /events/<slug> on a festival site. On a theatre site
     the public site's page sends it back to /shows or /whats-on (TT-13). -->
<script setup lang="ts">
const route = useRoute()
</script>

<template>
  <PublicSiteProduction
    :slug="String(route.params.slug)"
    prefix="events"
  />
</template>
