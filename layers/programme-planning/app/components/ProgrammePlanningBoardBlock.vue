<!-- A block on the Day view. A draft placement or a pencil of this plan is `movable`: picked up by pointer or
     finger and dropped on another time or space; Move in "Placed on this day" is the keyboard's way. A `host`
     takes an accepted entry dropped on it into its line-up (PP-18). -->
<script setup lang="ts">
import { useDraggable, useDroppable } from '@dnd-kit/vue'
import { blockDropKey, dragKey } from '../utils/boardDrop'

const props = defineProps<{ id: string, movable: boolean, pencil?: boolean, host?: boolean }>()
const el = useTemplateRef<HTMLElement>('el')
const { isDragging } = useDraggable({ id: () => dragKey({ kind: props.pencil ? 'pencil' : 'placement', id: props.id }), element: () => props.movable ? el.value : null, handle: el })
// Above the column it sits in, so a drop on the block joins the line-up rather than placing beside it.
const HIGH = 3 // not-policy: dnd-kit's CollisionPriority.High
const { isDropTarget } = useDroppable({ id: () => blockDropKey(props.id), element: () => props.host ? el.value : null, collisionPriority: HIGH })
</script>

<template>
  <li
    ref="el"
    role="listitem"
    tabindex="-1"
    :class="[movable && 'cursor-grab touch-none', isDragging && 'opacity-60', isDropTarget && 'ring-2 ring-primary']"
  >
    <slot />
  </li>
</template>
