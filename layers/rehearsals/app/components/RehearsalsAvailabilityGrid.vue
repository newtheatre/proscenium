<!-- P4's grid (RH-24; rule F2): the team down, the days across, each cell the person's level over the
     day's usual call time, and under each day how many are free. Each level has a pattern and a word as
     well as a colour; a reason shows only where Availability allows it. A manager plans a call from a day. -->
<script setup lang="ts">
import type { GridCell, GridLevel } from '../../shared/availability-grid'

const props = defineProps<{ days: string[], people: { accountId: string, name: string, cells: GridCell[] }[], canPlan?: boolean, today?: string }>()
const emit = defineEmits<{ plan: [day: string] }>()
const { t } = useT()
const dates = useDates()
const freeOn = (i: number) => props.people.filter(p => p.cells[i]?.level === 'free').length
const plannable = (day: string) => props.canPlan && (!props.today || day >= props.today)

const SHADE: Record<GridLevel, string> = { busy: 'bg-error/25', maybe: 'bg-warning/30', unknown: 'rehearsals-hatch', free: '' }
const LEGEND: GridLevel[] = ['busy', 'maybe', 'unknown', 'free']
const wordOf = (c: GridCell) => c.word
  ? t(`rehearsals.strip.${c.word}`, { from: c.from ? dates.time(c.from) : '', until: c.until ? dates.time(c.until) : '' })
  : ''
const shortOf = (c: GridCell) => c.level === 'busy' ? (c.word === 'out' ? t('rehearsals.availability.short.out') : wordOf(c)) : c.level === 'free' ? '' : t(`rehearsals.availability.short.${c.level}`)
const labelOf = (name: string, day: string, c: GridCell) => [name, dates.dayBrief(day), t(`rehearsals.availability.level.${c.level}`), c.level === 'busy' || c.level === 'maybe' ? wordOf(c) : '', c.reason ?? '']
  .filter(Boolean).join(', ')
</script>

<template>
  <div class="space-y-2">
    <div class="max-h-[36rem] overflow-auto rounded-md border border-default">
      <table class="border-collapse text-xs">
        <caption class="sr-only">
          {{ t('rehearsals.availability.caption') }}
        </caption>
        <thead class="sticky top-0 z-10 bg-default">
          <tr>
            <th
              scope="col"
              class="sticky start-0 z-20 min-w-36 border-b border-default bg-default p-1 text-start"
            >
              {{ t('rehearsals.availability.person') }}
            </th>
            <th
              v-for="d in days"
              :key="d"
              scope="col"
              class="min-w-16 border-b border-s border-default p-1 text-start font-semibold text-highlighted"
            >
              <UButton
                v-if="plannable(d)"
                :label="dates.dayAxis(d)"
                :aria-label="t('rehearsals.availability.plan-on', { day: dates.dayNamed(d) })"
                variant="link"
                size="xs"
                class="p-0 font-semibold"
                @click="emit('plan', d)"
              />
              <template v-else>
                {{ dates.dayAxis(d) }}
              </template>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="p in people"
            :key="p.accountId"
          >
            <th
              scope="row"
              class="sticky start-0 z-10 border-t border-default bg-default p-1 text-start font-medium"
            >
              {{ p.name }}
            </th>
            <td
              v-for="(c, i) in p.cells"
              :key="days[i]"
              class="h-8 border-s border-t border-default p-1 align-middle"
              :class="SHADE[c.level]"
            >
              <UTooltip
                v-if="c.level !== 'free'"
                :text="labelOf(p.name, days[i]!, c)"
              >
                <span
                  tabindex="0"
                  class="block truncate"
                  :aria-label="labelOf(p.name, days[i]!, c)"
                >{{ shortOf(c) }}</span>
              </UTooltip>
            </td>
          </tr>
        </tbody>
        <tfoot class="sticky bottom-0 bg-default">
          <tr>
            <th
              scope="row"
              class="sticky start-0 z-10 border-t border-default bg-default p-1 text-start font-semibold"
            >
              {{ t('rehearsals.availability.free-row') }}
            </th>
            <td
              v-for="(d, i) in days"
              :key="d"
              class="border-s border-t border-default p-1 font-semibold text-highlighted tabular-nums"
            >
              {{ t('rehearsals.availability.free-count', { count: freeOn(i), all: people.length }) }}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
    <ul
      class="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted"
      :aria-label="t('rehearsals.availability.key')"
    >
      <li
        v-for="level in LEGEND"
        :key="level"
        class="flex items-center gap-1.5"
      >
        <span
          class="inline-block size-3.5 rounded-sm border border-default"
          :class="SHADE[level]"
        />{{ t(`rehearsals.availability.level.${level}`) }}
      </li>
    </ul>
  </div>
</template>

<style scoped>
.rehearsals-hatch {
  background-image: repeating-linear-gradient(135deg, var(--ui-bg-accented) 0 4px, transparent 4px 8px);
}
</style>
