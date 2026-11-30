<!-- One space's column on the Day view, and a place to drop a tray entry or a draft placement (PP-04). -->
<script setup lang="ts">
import { useDroppable } from '@dnd-kit/vue'
import { dropKey } from '../utils/boardDrop'

const props = defineProps<{ spaceId: string, label: string }>()
const el = useTemplateRef<HTMLElement>('el')
const { isDropTarget } = useDroppable({ id: () => dropKey(props.spaceId), element: el })
</script>

<template>
  <section
    ref="el"
    :aria-label="label"
    :data-drop-target="isDropTarget || undefined"
    class="relative border-s border-default"
    :class="isDropTarget && 'bg-primary/5 ring-2 ring-inset ring-primary/50'"
  >
    <slot />
  </section>
</template>
