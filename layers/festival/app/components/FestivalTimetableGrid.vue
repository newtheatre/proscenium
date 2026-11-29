<!-- A day's timetable as a grid for a wide screen (P2): the festival's columns across, time down at a
     minute a pixel, header and times kept in view. A drop-in band sits behind a column's timed blocks;
     overlapping blocks sit side by side (TT-3). Tab reaches the blocks in time order. -->
<script setup lang="ts">
import type { FestivalDay } from '../../shared/festival'
import { clockOf } from '../../shared/festival'
import { lanesOf } from '../../shared/timetable'
import type { TimetableColumn, TimetableEntry } from '../../shared/timetable'

const props = defineProps<{ entries: TimetableEntry[], columns: TimetableColumn[], day: FestivalDay | undefined, showPath: (slug: string) => string, starOf?: (e: TimetableEntry) => boolean | null }>()
defineEmits<{ star: [id: string] }>()
const { t } = useT()
const HOUR = 60 // not-policy: minutes in an hour

const used = computed(() => props.columns.filter(c => c.id !== 'other' || props.entries.some(e => e.column === 'other')))
const top = computed(() => {
  const first = Math.min(...props.entries.map(e => e.from ?? 0))
  return props.day?.gridFrom ?? Math.floor((Number.isFinite(first) ? first : 0) / HOUR) * HOUR
})
const foot = computed(() => {
  const last = Math.max(...props.entries.map(e => e.until ?? 0), top.value + HOUR)
  return props.day?.gridUntil ?? Math.ceil(last / HOUR) * HOUR
})
const hours = computed(() => Array.from({ length: Math.ceil((foot.value - top.value) / HOUR) }, (_, i) => top.value + i * HOUR))
const label = (c: TimetableColumn) => c.label || t('festival.public.other-venues')

function blocks(column: string) {
  const mine = props.entries.filter(e => e.column === column)
  const timed = mine.filter(e => !e.dropIn)
  const { lane, count } = lanesOf(timed)
  return [
    ...mine.filter(e => e.dropIn).map(e => ({ e, style: { top: `${(e.from ?? 0) - top.value}px`, height: `${(e.until ?? 0) - (e.from ?? 0)}px`, left: '0', width: '100%' }, band: true })),
    ...timed.map(e => ({ e, style: { top: `${(e.from ?? 0) - top.value}px`, height: `${Math.max((e.until ?? 0) - (e.from ?? 0), 20)}px`, left: `${(lane.get(e.id)! / count) * 100}%`, width: `${100 / count}%` }, band: false })), // not-policy: the shortest block that holds a title
  ]
}
</script>

<template>
  <div
    class="max-h-[80vh] overflow-auto rounded-md border border-default"
    role="region"
    :aria-label="t('festival.public.grid')"
    tabindex="0"
  >
    <div
      class="grid"
      :style="{ gridTemplateColumns: `4rem repeat(${used.length}, minmax(10rem, 1fr))` }"
    >
      <div class="sticky top-0 left-0 z-30 border-b border-default bg-default" />
      <div
        v-for="c in used"
        :key="c.id"
        class="sticky top-0 z-20 flex items-center gap-2 border-b border-l border-default bg-default px-2 py-2 text-sm font-medium"
      >
        <span
          v-if="c.colour"
          class="size-3 shrink-0"
          :style="{ backgroundColor: c.colour }"
          aria-hidden="true"
        />
        {{ label(c) }}
      </div>
      <div
        class="sticky left-0 z-10 bg-default"
        :style="{ height: `${foot - top}px` }"
      >
        <div
          v-for="h in hours"
          :key="h"
          class="absolute px-2 text-xs tabular-nums text-muted"
          :style="{ top: `${h - top}px` }"
        >
          {{ clockOf(h) }}
        </div>
      </div>
      <div
        v-for="c in used"
        :key="c.id"
        class="relative border-l border-default"
        :style="{ height: `${foot - top}px` }"
      >
        <div
          v-for="b in blocks(c.id)"
          :key="b.e.id"
          class="absolute flex items-start gap-1 overflow-hidden rounded-sm border px-1.5 py-1 text-xs"
          :class="b.band ? 'z-0 border-dashed border-default bg-elevated/60 text-muted' : 'z-10 border-default bg-default hover:bg-elevated'"
          :style="b.style"
        >
          <NuxtLink
            :to="showPath(b.e.productionSlug)"
            class="min-w-0 flex-1"
          >
            <span
              class="block font-medium"
              :class="b.e.cancelled && 'line-through'"
            >{{ b.e.title }}</span>
            <span
              v-if="b.e.cancelled"
              class="text-error"
            >{{ t('festival.public.cancelled') }}</span>
          </NuxtLink>
          <FestivalStar
            v-if="starOf && starOf(b.e) !== null"
            small
            :starred="starOf(b.e)!"
            :title="b.e.title"
            @toggle="$emit('star', b.e.id)"
          />
        </div>
      </div>
    </div>
  </div>
</template>
