<!-- The shared calendar (UI-35): every module that shows time draws it with this, never its own.
     Month, week and day views, and a List view of the same items that is the equal route and the
     one shown at phone width. Items are placed on the operating day they belong to, so a block that
     crosses midnight is drawn once, on its night. Each block shows its state three ways: a word, an
     edge style and a colour, the colour one of the eight named calendar colours. -->
<script setup lang="ts">
import { today } from '@internationalized/date'

export interface CalendarItem {
  id: string
  title: string
  /** A second line, such as the space. */
  detail?: string
  /** The operating day it belongs to, YYYY-MM-DD. */
  day: string
  /** For an item over several days, the last one it touches. */
  lastDay?: string
  /** Absent for an all-day item. */
  startsAt?: number
  endsAt?: number
  /** The day view's column it sits in; absent for one that spans every column. */
  column?: string
  /** One of the eight calendar colours, 1 to 8. */
  colour: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8
  /** The state in words, and the edge that goes with it. `usual` marks the state most blocks are in: its word is read out but not drawn. */
  state: { label: string, edge: 'solid' | 'dashed' | 'dotted' | 'double', usual?: boolean }
  /** Where acting on the block goes: the record's page. */
  to?: string
  /** In the week view, it can be dragged to another day; the board emits `move`. */
  movable?: boolean
}
export type CalendarView = 'month' | 'week' | 'day' | 'list'

const props = withDefaults(defineProps<{
  view: CalendarView
  /** The days drawn, in order: six weeks for a month, seven for a week, one for a day. */
  days: string[]
  /** The month being shown, YYYY-MM, so days outside it are dimmed. */
  month?: string
  items: CalendarItem[]
  /** The day view's columns, such as spaces. */
  columns?: { id: string, label: string }[]
  /** What the list says when there is nothing. */
  empty?: string
  /** A one-line key to the colours this calendar gives meaning to, drawn above it. */
  legend?: { colour: CalendarItem['colour'], label: string }[]
}>(), { month: undefined, columns: () => [], empty: undefined, legend: () => [] })

const emit = defineEmits<{ day: [day: string], move: [move: { id: string, day: string }] }>()
/** `day-note`: a line under each day's heading in the week and list views, such as who is away. */
/** `column-note`: under a column's heading in the day view, such as a link to book that room on that day. */
defineSlots<{ 'day-note'?: (props: { day: string }) => unknown, 'column-note'?: (props: { column: string, day: string }) => unknown }>()
const dates = useDates()
const { t } = useT()
// Today, in the theatre's days, is ringed in the month and week so the eye finds it at once.
const todayIs = computed(() => today(dates.zone.value).toString())

// An item belongs to every day from its day to its last one.
const covers = (item: CalendarItem, day: string) => item.day <= day && day <= (item.lastDay ?? item.day)
const ordered = computed(() => [...props.items].sort((a, b) => (a.startsAt === undefined ? -1 : 0) - (b.startsAt === undefined ? -1 : 0) || (a.startsAt ?? 0) - (b.startsAt ?? 0) || a.title.localeCompare(b.title)))
const on = (day: string) => ordered.value.filter(i => covers(i, day))
const when = (item: CalendarItem) => item.startsAt === undefined ? t('core.calendar.all-day') : `${dates.time(item.startsAt)}${item.endsAt ? `–${dates.time(item.endsAt)}` : ''}`
const edge = { solid: 'border-solid', dashed: 'border-dashed', dotted: 'border-dotted', double: 'border-double border-4' } as const

const MONTH_SHOWS = 3 // not-policy: blocks in a month cell before "more"
const weekdays = computed(() => props.days.slice(0, 7))
const listDays = computed(() => props.days.filter(d => on(d).length))

// The day view on a phone shows one column, chosen from a menu.
const day = computed(() => props.days[0] ?? '')
const spanning = computed(() => on(day.value).filter(i => !i.column))
const chosen = ref<string | undefined>(undefined)
watch(() => props.columns, (cols) => {
  if (!cols.some(c => c.id === chosen.value)) chosen.value = cols[0]?.id
}, { immediate: true })
</script>

<template>
  <div>
    <ul
      v-if="legend.length"
      class="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted"
      :aria-label="t('core.calendar.key')"
    >
      <li
        v-for="entry in legend"
        :key="entry.colour"
        class="flex items-center gap-1.5"
      >
        <span
          :class="`calendar-${entry.colour}`"
          class="inline-block size-3.5 rounded-sm border-2 border-(--cal-edge) bg-(--cal-fill)"
        />{{ entry.label }}
      </li>
    </ul>
    <!-- The List view: always at phone width for the month and week, and wherever it is chosen. -->
    <div
      :class="view === 'list' ? '' : (view === 'day' ? 'hidden' : 'sm:hidden')"
      class="space-y-4"
    >
      <p
        v-if="!listDays.length"
        class="text-muted"
      >
        {{ empty ?? t('core.calendar.nothing') }}
      </p>
      <section
        v-for="d in listDays"
        :key="d"
        :aria-label="dates.dayLong(d)"
      >
        <h3 class="mb-2 text-sm font-semibold">
          {{ dates.dayNamed(d) }}
        </h3>
        <slot
          name="day-note"
          :day="d"
        />
        <ul class="space-y-2">
          <li
            v-for="item in on(d)"
            :key="item.id"
          >
            <CalendarBlock
              :item="item"
              :when="when(item)"
              :edge="edge[item.state.edge]"
            />
          </li>
        </ul>
      </section>
    </div>

    <!-- Month -->
    <div
      v-if="view === 'month'"
      class="hidden sm:block"
    >
      <div
        class="grid grid-cols-7 border-b border-default text-xs font-medium text-muted"
        aria-hidden="true"
      >
        <div
          v-for="d in weekdays"
          :key="d"
          class="px-2 py-1"
        >
          {{ dates.dayNamed(d).split(/[ ,]/)[0] }}
        </div>
      </div>
      <ol class="grid grid-cols-7 border-s border-default">
        <li
          v-for="d in days"
          :key="d"
          class="min-h-28 border-e border-b border-default p-1"
          :class="month && !d.startsWith(month) ? 'bg-elevated/50' : ''"
        >
          <UButton
            :label="String(Number(d.slice(8)))"
            :aria-label="dates.dayLong(d)"
            :aria-current="d === todayIs ? 'date' : undefined"
            :variant="d === todayIs ? 'solid' : 'ghost'"
            color="neutral"
            size="xs"
            :class="month && !d.startsWith(month) && d !== todayIs ? 'text-muted' : ''"
            @click="emit('day', d)"
          />
          <ul class="mt-1 space-y-1">
            <li
              v-for="item in on(d).slice(0, MONTH_SHOWS)"
              :key="item.id"
            >
              <CalendarBlock
                :item="item"
                :when="when(item)"
                :edge="edge[item.state.edge]"
                compact
              />
            </li>
          </ul>
          <UButton
            v-if="on(d).length > MONTH_SHOWS"
            :label="t('core.calendar.more', { count: on(d).length - MONTH_SHOWS })"
            variant="link"
            color="neutral"
            size="xs"
            @click="emit('day', d)"
          />
        </li>
      </ol>
    </div>

    <!-- Week -->
    <CalendarWeek
      v-else-if="view === 'week'"
      :days="days"
      :on="on"
      :when="when"
      :edges="edge"
      :today="todayIs"
      @day="emit('day', $event)"
      @move="emit('move', $event)"
    >
      <template #day-note="{ day: d }">
        <slot
          name="day-note"
          :day="d"
        />
      </template>
    </CalendarWeek>

    <!-- Day: what spans every column first, then one column for each, or the chosen one on a phone. -->
    <div
      v-else-if="view === 'day'"
      class="space-y-3"
    >
      <ul
        v-if="spanning.length"
        class="space-y-1"
      >
        <li
          v-for="item in spanning"
          :key="item.id"
        >
          <CalendarBlock
            :item="item"
            :when="when(item)"
            :edge="edge[item.state.edge]"
          />
        </li>
      </ul>
      <USelect
        v-if="columns.length > 1"
        v-model="chosen"
        :items="columns.map(c => ({ value: c.id, label: c.label }))"
        :aria-label="t('core.calendar.column')"
        class="sm:hidden"
      />
      <ol
        class="grid gap-3"
        :style="{ '--cols': Math.max(columns.length, 1) }"
        :class="columns.length > 1 ? 'sm:grid-cols-[repeat(var(--cols),minmax(0,1fr))]' : ''"
      >
        <li
          v-for="c in columns"
          :key="c.id"
          class="min-w-0"
          :class="c.id === chosen ? '' : 'hidden sm:block'"
        >
          <h3 class="mb-2 text-sm font-semibold">
            {{ c.label }}
          </h3>
          <slot
            name="column-note"
            :column="c.id"
            :day="day"
          />
          <p
            v-if="!on(day).some(i => i.column === c.id)"
            class="text-sm text-muted"
          >
            {{ t('core.calendar.free') }}
          </p>
          <ul class="space-y-1">
            <li
              v-for="item in on(day).filter(i => i.column === c.id)"
              :key="item.id"
            >
              <CalendarBlock
                :item="item"
                :when="when(item)"
                :edge="edge[item.state.edge]"
              />
            </li>
          </ul>
        </li>
      </ol>
    </div>
  </div>
</template>
