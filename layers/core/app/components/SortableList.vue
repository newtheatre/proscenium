<!-- A RecordList whose rows can be dragged into a new order, with @dnd-kit/vue. Its rows are
     SortableRow, each given its `id` and its `index`. A row is picked up by its handle (an element
     with `data-drag-handle`): with a pointer or a finger by dragging, from the keyboard with Space
     or Enter, then the arrow keys, then Space or Enter again to drop or Escape to cancel. Up and Down
     on a handle move its row one place at once, and the handle keeps the focus. The list does not
     reorder anything itself: it says what moved with `reorder` (awaited, for a move that saves), and
     the page puts its own array in the new order. Give menu equivalents too (Move up, Move down). -->
<script setup lang="ts">
import { DragDropProvider } from '@dnd-kit/vue'
import { isSortable } from '@dnd-kit/vue/sortable'

type Move = { id: string, from: number, to: number }
const props = defineProps<{
  label?: string
  /** No frame of its own beside other content in a card; all of a PageSection, it is flush already. */
  flush?: boolean
  /** `@reorder`: a row was dragged or stepped to a new place. */
  onReorder?: (move: Move) => unknown
}>()
const rows = reactive(new Set<string>())
provide(SORTABLE_MOVES, {
  count: () => rows.size,
  move: m => props.onReorder?.(m),
  join: (id) => {
    rows.add(id)
    return () => rows.delete(id)
  },
})

function onDragEnd(event: { canceled: boolean, operation: { source: unknown } }) {
  if (event.canceled) return
  const source = event.operation.source
  if (!isSortable(source as never)) return
  const { id, initialIndex, index } = source as unknown as { id: string | number, initialIndex: number, index: number }
  if (initialIndex === index) return
  void props.onReorder?.({ id: String(id), from: initialIndex, to: index })
}
</script>

<template>
  <DragDropProvider @drag-end="onDragEnd">
    <RecordList
      :label="label"
      :flush="flush"
    >
      <slot />
    </RecordList>
  </DragDropProvider>
</template>
