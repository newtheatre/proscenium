<!-- The star (PL-1): adds a performance to My plan or takes it out. A 44-pixel target, or 24 inside a grid block. -->
<script setup lang="ts">
defineProps<{ starred: boolean, title: string, small?: boolean }>()
defineEmits<{ toggle: [] }>()
const { t } = useT()
</script>

<template>
  <IconButton
    :icon="starred ? 'i-lucide-star-off' : 'i-lucide-star'"
    :color="starred ? 'primary' : 'neutral'"
    :variant="starred ? 'soft' : 'ghost'"
    :label="t(starred ? 'festival.plan.unstar' : 'festival.plan.star', { title })"
    :aria-pressed="starred"
    :size="small ? 'xs' : 'md'"
    :class="small ? 'size-6' : 'size-11'"
    class="shrink-0 justify-center"
    @click="$emit('toggle')"
  />
</template>
