<!-- The festival map as the public and the acts see it: the image, described, opening full size. The
     link's name is the description followed by what the link does, so neither hides the other. -->
<script setup lang="ts">
defineProps<{ map: { url: string, altText: string | null } }>()
const { t } = useT()
</script>

<template>
  <a
    :href="map.url"
    target="_blank"
    class="block max-w-3xl"
  >
    <img
      :src="map.url"
      :alt="map.altText ?? ''"
      class="w-full rounded-md border border-default"
      loading="lazy"
    >
    <span class="sr-only">{{ t('festival.map.open-full') }}</span>
  </a>
</template>
