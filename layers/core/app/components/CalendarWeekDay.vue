<!-- One day of the calendar's week, and a place to drop a movable block. -->
<script setup lang="ts">
import { useDroppable } from '@dnd-kit/vue'

const props = defineProps<{ day: string }>()
const el = useTemplateRef<HTMLElement>('el')
const { isDropTarget } = useDroppable({ id: () => props.day, element: el })
</script>

<template>
  <li
    ref="el"
    class="min-w-0 rounded-md"
    :class="isDropTarget ? 'ring-2 ring-primary/50' : ''"
  >
    <slot />
  </li>
</template>
