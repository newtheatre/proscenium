<!-- The stores tree's top level as a place to drop a location (INV-07), shown while one is dragged. -->
<script setup lang="ts">
import { useDroppable } from '@dnd-kit/vue'

const { t } = useT()
const el = useTemplateRef<HTMLElement>('el')
const { isDropTarget } = useDroppable({ id: 'into:top', element: el })
</script>

<template>
  <div
    ref="el"
    class="rounded-md border border-dashed border-default p-3 text-center text-sm text-muted"
    :class="isDropTarget ? 'ring-2 ring-primary/50' : ''"
  >
    {{ t('inventory.locations.drop-top') }}
  </div>
</template>
