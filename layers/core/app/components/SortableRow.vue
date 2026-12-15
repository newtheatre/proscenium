<!-- A RecordListItem that can be dragged inside a SortableList. It takes the item's props and
     slots as they are; put the handle (an element with `data-drag-handle`) in the `leading` slot.
     `id` is the row's key and `index` its place in the list. Every slot of the item passes through
     (`name`, `description`, `below`, `trailing`), so a row can hold an inline rename or a short form:
     only the handle drags, and fields in the row take the pointer and the keyboard as usual. Up and Down
     on the handle step the row, unless the page's own handler on it has already done so. -->
<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import { useSortable } from '@dnd-kit/vue/sortable'
import { handleKeyMove, SORTABLE_MOVES } from '../utils/handle-keys'

const props = defineProps<{ id: string, index: number, to?: string, icon?: string, name?: string, description?: string, muted?: boolean, label?: string, align?: 'center' | 'start' }>()
const row = ref<ComponentPublicInstance | null>(null)
const handle = shallowRef<HTMLElement | null>(null)
const { isDragging } = useSortable({
  id: () => props.id,
  index: () => props.index,
  // Without a handle the row is read-only: registered, dnd-kit would turn the whole row into a button.
  element: () => handle.value ? row.value : null,
  handle,
})
// Found again after each update: a row that redraws (an inline rename opening) gets a new handle element.
const find = () => { handle.value = (row.value?.$el as HTMLElement | undefined)?.querySelector<HTMLElement>('[data-drag-handle]') ?? null }
onMounted(find)
onUpdated(find)

// Arrow keys on the handle ask the list for a one-place move and keep the keyboard on the handle.
const list = inject(SORTABLE_MOVES, undefined)
if (list) onScopeDispose(list.join(props.id))
async function step(event: KeyboardEvent) {
  const by = handleKeyMove(event)
  if (!by || !list || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  event.preventDefault()
  const to = props.index + by
  if (to < 0 || to >= list.count()) return
  const refocus = () => {
    if (!document.activeElement || document.activeElement === document.body) handle.value?.focus()
  }
  const done = list.move({ id: props.id, from: props.index, to })
  await nextTick()
  refocus()
  await done
  await nextTick()
  refocus()
}
watch(handle, (now, before) => {
  before?.removeEventListener('keydown', step)
  now?.addEventListener('keydown', step)
})
onBeforeUnmount(() => handle.value?.removeEventListener('keydown', step))
</script>

<template>
  <RecordListItem
    ref="row"
    :to="to"
    :icon="icon"
    :name="name"
    :description="description"
    :muted="muted"
    :label="label"
    :align="align"
    :class="isDragging && 'opacity-60'"
  >
    <template
      v-for="(_, slot) in $slots"
      :key="slot"
      #[slot]
    >
      <slot :name="slot" />
    </template>
  </RecordListItem>
</template>
