<!-- The shared calendar's week (UI-35): seven days side by side. A block marked `movable` can be
     dragged to another day with a pointer or a finger; the week says what moved with `move` and the
     page does the moving, so give an equal way to change the day beside it. -->
<script setup lang="ts">
import { DragDropProvider, PointerSensor } from '@dnd-kit/vue'
import type { CalendarItem } from './CalendarBoard.vue'

const props = defineProps<{ days: string[], on: (day: string) => CalendarItem[], when: (item: CalendarItem) => string, edges: Record<CalendarItem['state']['edge'], string>, today?: string }>()
const emit = defineEmits<{ day: [day: string], move: [move: { id: string, day: string }] }>()
defineSlots<{ 'day-note'?: (props: { day: string }) => unknown }>()
const dates = useDates()
const sensors = [PointerSensor]

function onEnd(event: { canceled: boolean, operation: { source: { id: unknown } | null, target: { id: unknown } | null } }) {
  const id = event.operation.source?.id
  const day = event.operation.target?.id
  if (event.canceled || typeof id !== 'string' || typeof day !== 'string') return
  const item = props.days.flatMap(props.on).find(i => i.id === id)
  if (item && item.day !== day) emit('move', { id, day })
}
</script>

<template>
  <DragDropProvider
    :sensors="sensors"
    @drag-end="onEnd"
  >
    <ol class="hidden gap-2 sm:grid sm:grid-cols-7">
      <CalendarWeekDay
        v-for="d in days"
        :key="d"
        :day="d"
      >
        <UButton
          :label="dates.dayNamed(d)"
          :aria-current="d === today ? 'date' : undefined"
          :variant="d === today ? 'solid' : 'ghost'"
          color="neutral"
          size="xs"
          class="mb-1 w-full justify-center"
          @click="emit('day', d)"
        />
        <slot
          name="day-note"
          :day="d"
        />
        <ul class="space-y-1">
          <template
            v-for="item in on(d)"
            :key="item.id"
          >
            <CalendarWeekItem
              v-if="item.movable && !item.lastDay"
              :item="item"
              :when="when(item)"
              :edge="edges[item.state.edge]"
            />
            <li v-else>
              <CalendarBlock
                :item="item"
                :when="when(item)"
                :edge="edges[item.state.edge]"
                compact
              />
            </li>
          </template>
        </ul>
      </CalendarWeekDay>
    </ol>
  </DragDropProvider>
</template>
