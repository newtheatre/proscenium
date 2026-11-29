<!-- Sponsors thanked in public (rule S4): each logo, or else the name, linking to the sponsor's own
     website where they gave one. -->
<script setup lang="ts">
import type { PublicSponsor } from '../composables/useSponsorshipText'

defineProps<{ sponsors: PublicSponsor[] }>()
</script>

<template>
  <ul class="grid grid-cols-2 gap-4 sm:grid-cols-3">
    <li
      v-for="s in sponsors"
      :key="s.id"
    >
      <component
        :is="s.link ? 'a' : 'div'"
        :href="s.link ?? undefined"
        :rel="s.link ? 'noopener' : undefined"
        target="_blank"
        class="flex h-24 items-center justify-center rounded-lg border border-default bg-white p-3 text-center font-medium text-neutral-900"
      >
        <img
          v-if="s.logoUrl"
          :src="s.logoUrl"
          :alt="s.logoAlt ?? s.name"
          class="max-h-full max-w-full object-contain"
          loading="lazy"
        >
        <span v-else>{{ s.name }}</span>
      </component>
    </li>
  </ul>
</template>
