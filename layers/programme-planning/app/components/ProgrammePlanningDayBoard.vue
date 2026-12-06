<!-- The board's Day view (PP-03): spaces across, time down, for one operating day between the plan's
     first and last hour. This plan's placements are drawn in front in colour; everything else that
     takes a space (other shows, closures, room bookings) is grey behind, named only where the reader
     may see it. Its pencils are dotted (PP-12). With `movable`, a column takes a drop and a draft placement can be dragged (PP-04).
     At phone width it is a list by space and time. -->
<script setup lang="ts">
import { asksAttention } from '../../shared/warnings'
import type { BoardDay, BoardItem, BoardSpace } from '../../shared/board'
import { HOUR_PX, openingScroll } from '../utils/boardDrop'

const props = defineProps<{
  day: BoardDay
  spaces: BoardSpace[]
  occupancy: { spaceId: string, items: BoardItem[] }[]
  movable?: boolean
}>()

const { t, te } = useT()
const { time, toLocal } = useDates()
const HOUR = 3_600_000 // not-policy: an hour in milliseconds
const EDGE = { solid: 'border-solid', dashed: 'border-dashed', dotted: 'border-dotted', double: 'border-double border-4' } as const
const OTHER_EDGE: Record<string, keyof typeof EDGE> = { 'performance-scheduled': 'solid', 'performance-draft': 'dashed', 'closure': 'double', 'public-holiday': 'dotted' }

const hours = computed(() => {
  const out: number[] = []
  for (let at = props.day.start; at < props.day.end; at += HOUR) out.push(at)
  return out
})
const height = computed(() => ((props.day.end - props.day.start) / HOUR) * HOUR_PX)
const kindWord = (kind: string) => te(`occupancy.kinds.${kind}`) ? t(`occupancy.kinds.${kind}`) : t('occupancy.kinds.other')

interface Block { id: string, title: string, day: string, startsAt: number, endsAt: number, colour: 1 | 8, state: { label: string, edge: keyof typeof EDGE, usual?: boolean } }
interface Drawn { key: string, block: Block, edge: string, when: string, top: number, height: number, mine: boolean, movable: boolean, pencil: boolean }
function edgeOf(item: BoardItem): keyof typeof EDGE {
  if (item.pencil) return 'dotted'
  if (item.placement) return item.kind === 'performance-scheduled' ? 'solid' : 'dashed'
  return OTHER_EDGE[item.kind] ?? 'solid'
}
function stateOf(item: BoardItem, edge: keyof typeof EDGE): Block['state'] {
  if (item.placement?.warnings.some(w => w.hard)) return { label: t('programme-planning.warnings.will-not-publish'), edge }
  if (item.placement?.warnings.some(asksAttention)) return { label: t('programme-planning.warnings.needs-a-look'), edge }
  if (item.pencil && item.pencil.option > 1) return { label: t('programme-planning.pencil.option', { option: item.pencil.option }), edge }
  return { label: kindWord(item.kind), edge, usual: !!item.placement && item.kind === 'performance-draft' }
}
function titleOf(item: BoardItem): string {
  const title = item.placement?.title ?? item.pencil?.title ?? item.label ?? t('programme-planning.board.busy')
  return item.lineUp.length ? t('programme-planning.line-up.block', { title, count: item.lineUp.length }) : title
}
function drawn(item: BoardItem): Drawn {
  const from = Math.max(item.from, props.day.start)
  const to = Math.min(item.to, props.day.end)
  const mine = !!item.placement || !!item.pencil
  const edge = edgeOf(item)
  return {
    key: `${item.record.type}:${item.record.id}`,
    block: {
      id: item.record.id,
      title: titleOf(item),
      day: item.day,
      startsAt: item.from,
      endsAt: item.to,
      colour: mine ? 1 : 8,
      state: stateOf(item, edge),
    },
    edge: EDGE[edge],
    when: `${time(item.from)}–${time(item.to)}`,
    top: ((from - props.day.start) / HOUR) * HOUR_PX,
    height: Math.max(((to - from) / HOUR) * HOUR_PX, HOUR_PX / 3),
    mine,
    movable: mine && !!props.movable && (!!item.pencil || item.kind === 'performance-draft'),
    pencil: !!item.pencil,
  }
}
const columns = computed(() => props.spaces.map((space) => {
  const items = props.occupancy.find(o => o.spaceId === space.id)?.items ?? []
  return { space, blocks: items.filter(i => i.to > props.day.start && i.from < props.day.end).map(drawn) }
}))
const placed = computed(() => columns.value.reduce((n, c) => n + c.blocks.filter(b => b.mine).length, 0))
// PP-39: the grid scrolls inside itself, so the spaces stay in view, and opens where the day's shows are.
const grid = useTemplateRef<HTMLElement>('grid')
function openAtShows() {
  if (!grid.value) return
  const tops = columns.value.flatMap(c => c.blocks.filter(b => b.mine).map(b => b.top))
  grid.value.scrollTop = openingScroll(tops, hours.value.map(toLocal))
}
onMounted(openAtShows)
watch(() => props.day.day, () => nextTick(openAtShows))
</script>

<template>
  <div class="space-y-3">
    <p
      v-if="!placed"
      class="text-sm text-muted"
    >
      {{ t('programme-planning.board.nothing-placed') }}
    </p>

    <!-- Phone: a list by space and time. -->
    <div class="space-y-4 sm:hidden">
      <p class="text-sm text-muted">
        {{ t('programme-planning.board.phone') }}
      </p>
      <section
        v-for="c in columns"
        :key="c.space.id"
        :aria-label="c.space.name"
      >
        <h3 class="mb-2 text-sm font-semibold text-highlighted">
          {{ c.space.name }}
        </h3>
        <p
          v-if="!c.blocks.length"
          class="text-sm text-muted"
        >
          {{ t('programme-planning.board.free') }}
        </p>
        <ul
          v-else
          class="space-y-2"
        >
          <li
            v-for="b in c.blocks"
            :key="b.key"
          >
            <CalendarBlock
              :item="b.block"
              :when="b.when"
              :edge="b.edge"
            />
          </li>
        </ul>
      </section>
    </div>

    <!-- Wider: spaces across, time down. -->
    <div
      ref="grid"
      class="hidden max-h-[75vh] overflow-auto rounded-md border border-default sm:block"
      role="region"
      tabindex="0"
      :aria-label="t('programme-planning.board.grid-label')"
    >
      <div
        class="grid min-w-max"
        :style="{ gridTemplateColumns: `3.5rem repeat(${Math.max(columns.length, 1)}, minmax(10rem, 1fr))` }"
      >
        <div class="sticky top-0 z-10 border-b border-default bg-default" />
        <div
          v-for="c in columns"
          :key="`head-${c.space.id}`"
          class="sticky top-0 z-10 border-b border-s border-default bg-default px-2 py-2"
        >
          <p class="text-sm font-medium text-highlighted">
            {{ c.space.name }}
          </p>
          <p
            v-if="c.space.venue !== c.space.name"
            class="text-xs text-muted"
          >
            {{ c.space.venue }}
          </p>
        </div>

        <div
          class="relative"
          :style="{ height: `${height}px` }"
          aria-hidden="true"
        >
          <span
            v-for="(at, i) in hours"
            :key="at"
            class="absolute end-2 -translate-y-1/2 text-xs text-muted"
            :style="{ top: `${i * HOUR_PX}px` }"
            :class="i === 0 ? 'translate-y-0' : ''"
          >{{ time(at) }}</span>
        </div>
        <ProgrammePlanningBoardColumn
          v-for="c in columns"
          :key="`col-${c.space.id}`"
          :space-id="c.space.id"
          :label="c.space.name"
          :style="{ height: `${height}px`, backgroundImage: `repeating-linear-gradient(to bottom, var(--ui-border) 0, var(--ui-border) 1px, transparent 1px, transparent ${HOUR_PX}px)` }"
        >
          <ul>
            <ProgrammePlanningBoardBlock
              v-for="b in c.blocks"
              :id="b.block.id"
              :key="b.key"
              :movable="b.movable"
              :pencil="b.pencil"
              :host="!!movable && b.mine && !b.pencil"
              class="absolute inset-x-1 overflow-hidden"
              :class="b.mine ? 'z-[2]' : 'z-[1] opacity-80'"
              :style="{ top: `${b.top}px`, height: `${b.height}px` }"
            >
              <CalendarBlock
                :item="b.block"
                :when="b.when"
                :edge="b.edge"
                class="h-full"
              />
            </ProgrammePlanningBoardBlock>
          </ul>
        </ProgrammePlanningBoardColumn>
      </div>
    </div>
  </div>
</template>
