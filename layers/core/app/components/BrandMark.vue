<!-- The theatre's mark in a shell's header (C-35): its logo, in the dark version where there is one,
     or its name when no logo is set. The logo's alt text falls back to the name. On paper (PrintSheet,
     a printed ticket or label) it is always the light version, since paper is white. -->
<script setup lang="ts">
withDefaults(defineProps<{ size?: 'xs' | 'sm' | 'md' | 'lg', paper?: boolean }>(), { size: 'md', paper: false })
const { t } = useT()
const { data: brand } = await useBrand()
const name = computed(() => brand.value?.name ?? t('core.public.default-name'))
const heights = { xs: 'h-6', sm: 'h-8', md: 'h-10', lg: 'h-12' }
</script>

<template>
  <img
    v-if="brand?.logo && paper"
    :src="brand.logo.url"
    :alt="brand.logo.alt || name"
    :width="brand.logo.width ?? undefined"
    :height="brand.logo.height ?? undefined"
    :class="['w-auto max-w-full object-contain object-left', heights[size]]"
  >
  <UColorModeImage
    v-else-if="brand?.logo"
    :light="brand.logo.url"
    :dark="brand.logoDark?.url ?? brand.logo.url"
    :alt="brand.logo.alt || name"
    :width="brand.logo.width ?? undefined"
    :height="brand.logo.height ?? undefined"
    :class="['w-auto max-w-full object-contain object-left', heights[size]]"
  />
  <span
    v-else
    class="truncate"
  >{{ name }}</span>
</template>
