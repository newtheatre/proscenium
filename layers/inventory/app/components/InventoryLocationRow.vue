<!-- One location in the stores tree (INV-07): dragged by its handle onto another location to go
     inside it, and a place another location can be dropped on. Its menu is the way without dragging. -->
<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import { useDraggable, useDroppable } from '@dnd-kit/vue'

const props = defineProps<{ id: string, name: string, description?: string, label: string, depth: number }>()
const { t } = useT()
const row = ref<ComponentPublicInstance | null>(null)
const handle = shallowRef<HTMLElement | null>(null)
const element = () => (row.value?.$el as HTMLElement | undefined) ?? null
const { isDragging } = useDraggable({ id: () => props.id, element, handle })
const { isDropTarget } = useDroppable({ id: () => `into:${props.id}`, element })
const find = () => { handle.value = element()?.querySelector<HTMLElement>('[data-drag-handle]') ?? null }
onMounted(find)
onUpdated(find)
</script>

<template>
  <RecordListItem
    ref="row"
    :name="name"
    :description="description"
    :label="label"
    :style="{ paddingInlineStart: `${(depth - 1) * 1.5}rem` }"
    :class="[isDragging && 'opacity-60', isDropTarget && !isDragging && 'ring-2 ring-primary/50']"
  >
    <template #leading>
      <IconButton
        :data-drag-handle="id"
        icon="i-lucide-grip-vertical"
        size="sm"
        class="cursor-grab touch-none"
        :label="t('inventory.locations.drag', { name: label })"
      />
    </template>
    <slot />
  </RecordListItem>
</template>
