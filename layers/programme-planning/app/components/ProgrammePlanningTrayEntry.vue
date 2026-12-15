<!-- An entry in the board's tray. An accepted one with a running time has a handle to drag it onto a
     space (PP-04); its menu's Place is the keyboard's way. -->
<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import { useDraggable } from '@dnd-kit/vue'
import { dragKey } from '../utils/boardDrop'

const props = defineProps<{ id: string, name: string, description: string, accepted: boolean, draggable: boolean }>()
const { t } = useT()
const row = ref<ComponentPublicInstance | null>(null)
const handle = shallowRef<HTMLElement | null>(null)
// Without a handle the row is left alone: registered, dnd-kit would turn the whole row into a button.
const { isDragging } = useDraggable({
  id: () => dragKey({ kind: props.accepted ? 'entry' : 'candidate', id: props.id }),
  element: () => handle.value ? row.value?.$el as HTMLElement : null,
  handle,
})
const find = () => { handle.value = (row.value?.$el as HTMLElement | undefined)?.querySelector<HTMLElement>('[data-drag-handle]') ?? null }
onMounted(find)
onUpdated(find)
</script>

<template>
  <RecordListItem
    ref="row"
    :icon="draggable ? undefined : accepted ? 'i-lucide-circle-check' : 'i-lucide-circle-dashed'"
    :name="name"
    :description="description"
    :muted="!accepted"
    :class="isDragging && 'opacity-60'"
  >
    <template
      v-if="draggable"
      #leading
    >
      <IconButton
        :data-drag-handle="id"
        icon="i-lucide-grip-vertical"
        size="sm"
        class="cursor-grab touch-none"
        :label="t('programme-planning.tray.drag', { title: name })"
      />
    </template>
    <slot />
  </RecordListItem>
</template>
