<!-- A movable block in the calendar's week, picked up and dragged by pointer or finger. Its own role and
     tabindex keep the drag library from turning the item into a button around the block's link. -->
<script setup lang="ts">
import { useDraggable } from '@dnd-kit/vue'
import type { CalendarItem } from './CalendarBoard.vue'

const props = defineProps<{ item: CalendarItem, when: string, edge: string }>()
const el = useTemplateRef<HTMLElement>('el')
const { isDragging } = useDraggable({ id: () => props.item.id, element: el, handle: el })
</script>

<template>
  <li
    ref="el"
    role="listitem"
    tabindex="-1"
    class="cursor-grab touch-none"
    :class="isDragging ? 'opacity-60' : ''"
  >
    <CalendarBlock
      :item="item"
      :when="when"
      :edge="edge"
      compact
    />
  </li>
</template>
