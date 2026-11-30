<!-- The Season view (screen 4): spaces as rows and the plan's days across, each day the count of what
     is on and a bar of how much of the board's day it fills; each space's offered slots sit below it
     as bands across their days. -->
<script setup lang="ts">
import type { OfferedSlot } from '../../shared/slots'
import type { SeasonAnswer } from '../../shared/season'

const props = defineProps<{ season: SeasonAnswer, slots: OfferedSlot[] }>()
const { t } = useT()
const { dayNamed, monthBrief } = useDates()

const cells = computed(() => new Map(props.season.cells.map(c => [`${c.spaceId}|${c.day}`, c])))
const cell = (spaceId: string, day: string) => cells.value.get(`${spaceId}|${day}`)
const fill = (minutes: number) => `${Math.min(100, Math.round((minutes / props.season.dayMinutes) * 100))}%` // not-policy: a share as a percentage
const dayOf = (day: string) => Number(day.slice(8, 10)) // not-policy: the day of the month from a date
const firstOfMonth = (day: string, i: number) => i === 0 || day.endsWith('-01')
const slotsIn = (spaceId: string) => props.slots.filter(s => s.spaceId === spaceId)
// A slot's band, clipped to the plan's days: the columns before it, its own, and the rest.
function span(slot: OfferedSlot) {
  const days = props.season.days
  const start = Math.max(0, days.indexOf(slot.firstDay))
  const end = days.includes(slot.lastDay) ? days.indexOf(slot.lastDay) : days.length - 1
  return { before: start, length: end - start + 1, after: days.length - end - 1 }
}
const said = (spaceId: string, day: string) => {
  const c = cell(spaceId, day)
  return c ? t('programme-planning.season.cell', { day: dayNamed(day), count: c.count }) : t('programme-planning.season.cell-empty', { day: dayNamed(day) })
}
</script>

<template>
  <div
    class="overflow-x-auto rounded-md border border-default"
    role="region"
    tabindex="0"
    :aria-label="t('programme-planning.season.caption')"
  >
    <table class="border-collapse text-xs">
      <caption class="sr-only">
        {{ t('programme-planning.season.caption') }}
      </caption>
      <thead>
        <tr>
          <th
            scope="col"
            class="sticky start-0 z-10 min-w-40 bg-default px-2 py-1 text-start font-medium text-muted"
          >
            {{ t('programme-planning.season.space') }}
          </th>
          <th
            v-for="(d, i) in season.days"
            :key="d"
            scope="col"
            class="w-9 min-w-9 px-0 py-1 text-center font-normal text-muted"
            :class="{ 'border-s border-default': firstOfMonth(d, i) }"
          >
            <span
              class="sr-only"
            >{{ dayNamed(d) }}</span>
            <span aria-hidden="true">
              <span
                v-if="firstOfMonth(d, i)"
                class="block font-medium text-highlighted"
              >{{ monthBrief(d) }}</span>
              {{ dayOf(d) }}
            </span>
          </th>
        </tr>
      </thead>
      <tbody>
        <template
          v-for="s in season.spaces"
          :key="s.id"
        >
          <tr class="border-t border-default">
            <th
              scope="row"
              class="sticky start-0 z-10 bg-default px-2 py-1 text-start font-medium text-highlighted"
            >
              {{ s.name }}
              <span class="block font-normal text-muted">{{ s.venue }}</span>
            </th>
            <td
              v-for="d in season.days"
              :key="d"
              class="relative h-10 p-0 text-center align-top"
              :aria-label="said(s.id, d)"
            >
              <template v-if="cell(s.id, d)">
                <span class="relative z-[1] block pt-1 font-medium text-highlighted">{{ cell(s.id, d)!.count }}</span>
                <span
                  class="absolute inset-x-0 bottom-0 bg-accented"
                  :style="{ height: fill(cell(s.id, d)!.minutes) }"
                  aria-hidden="true"
                />
              </template>
            </td>
          </tr>
          <tr
            v-for="slot in slotsIn(s.id)"
            :key="slot.id"
          >
            <th
              scope="row"
              class="sticky start-0 z-10 bg-default px-2 py-1 text-start font-normal text-muted"
            >
              {{ t('programme-planning.season.slot-row') }}
            </th>
            <td
              v-if="span(slot).before"
              :colspan="span(slot).before"
            />
            <td
              :colspan="span(slot).length"
              class="p-0.5"
            >
              <ProgrammePlanningSlotBand :offered="slot" />
            </td>
            <td
              v-if="span(slot).after"
              :colspan="span(slot).after"
            />
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</template>
