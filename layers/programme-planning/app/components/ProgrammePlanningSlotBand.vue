<!-- An offered slot drawn across its days in the Season view (screen 4); an accepted entry dropped on it
     is placed in it (P4). -->
<script setup lang="ts">
import { useDroppable } from '@dnd-kit/vue'
import { slotDropKey } from '../utils/boardDrop'
import type { OfferedSlot } from '../../shared/slots'

const props = defineProps<{ offered: OfferedSlot }>()
const { t } = useT()
const el = useTemplateRef<HTMLElement>('el')
const { isDropTarget } = useDroppable({ id: () => slotDropKey(props.offered.id), element: el })
const full = computed(() => props.offered.taken >= props.offered.takes)
</script>

<template>
  <div
    ref="el"
    class="flex h-8 items-center gap-2 overflow-hidden border border-dashed px-2 text-xs"
    :class="isDropTarget ? 'border-primary bg-primary/10' : full ? 'border-default bg-muted text-muted' : 'border-accented bg-elevated'"
  >
    <span class="truncate font-medium text-highlighted">{{ offered.label }}</span>
    <span class="shrink-0 text-muted">{{ t('programme-planning.slot.taken', { taken: offered.taken, takes: offered.takes }) }}</span>
  </div>
</template>
