<!-- The festival map as the public and the acts see it: the image, described, opening full size. -->
<script setup lang="ts">
defineProps<{ map: { url: string, altText: string | null } }>()
const { t } = useT()
</script>

<template>
  <a
    :href="map.url"
    target="_blank"
    class="block max-w-3xl"
    :aria-label="t('festival.map.open-full')"
  >
    <img
      :src="map.url"
      :alt="map.altText ?? ''"
      class="w-full rounded-md border border-default"
      loading="lazy"
    >
  </a>
</template>
