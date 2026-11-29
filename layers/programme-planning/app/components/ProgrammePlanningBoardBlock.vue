<!-- A block on the Day view. A draft placement or a pencil of this plan is `movable`: picked up by pointer or
     finger and dropped on another time or space; Move in "Placed on this day" is the keyboard's way. -->
<script setup lang="ts">
import { useDraggable } from '@dnd-kit/vue'
import { dragKey } from '../utils/boardDrop'

const props = defineProps<{ id: string, movable: boolean, pencil?: boolean }>()
const el = useTemplateRef<HTMLElement>('el')
const { isDragging } = useDraggable({ id: () => dragKey({ kind: props.pencil ? 'pencil' : 'placement', id: props.id }), element: () => props.movable ? el.value : null, handle: el })
</script>

<template>
  <li
    ref="el"
    role="listitem"
    tabindex="-1"
    :class="[movable && 'cursor-grab touch-none', isDragging && 'opacity-60']"
  >
    <slot />
  </li>
</template>
