<!-- The breakdown grid (P3, RH-09): units down the side, grouped by act, the team across, a tick where
     a person is in a unit and a count per unit. A real table, so each tick is read with its unit and
     person; arrow keys move between ticks and Space toggles. Cast only by default. -->
<script setup lang="ts">
const props = defineProps<{ breakdown: Awaited<ReturnType<typeof useBreakdown>> }>()
const { t } = useT()
const b = props.breakdown
const grid = useTemplateRef<HTMLElement>('grid')

const groups = computed(() => {
  const out: { key: string, label: string | null, units: NonNullable<typeof b.data.value>['units'] }[] = []
  for (const unit of b.data.value?.units ?? []) {
    const last = out.at(-1)
    if (last && last.label === unit.groupLabel) last.units.push(unit)
    else out.push({ key: `${out.length}:${unit.groupLabel ?? ''}`, label: unit.groupLabel, units: [unit] })
  }
  return out
})
const canManage = computed(() => !!b.data.value?.canManage)

/** Arrow keys move focus between ticks, row by row and column by column. */
function move(event: KeyboardEvent) {
  const steps: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }
  const step = steps[event.key]
  const from = (event.target as HTMLElement).closest<HTMLElement>('[data-cell]')
  if (!step || !from || !grid.value) return
  const [row, col] = from.dataset.cell!.split(':').map(Number) as [number, number]
  const next = grid.value.querySelector<HTMLElement>(`[data-cell="${row + step[0]}:${col + step[1]}"] button, [data-cell="${row + step[0]}:${col + step[1]}"] input`)
  if (!next) return
  event.preventDefault()
  next.focus()
}
const rowOf = (unitId: string) => (b.data.value?.units ?? []).findIndex(u => u.id === unitId)
</script>

<template>
  <EmptyState
    v-if="!b.data.value?.units.length"
    icon="i-lucide-list-tree"
    :title="t('rehearsals.breakdown.none')"
    :description="canManage ? t('rehearsals.breakdown.none-help') : undefined"
  />
  <div
    v-else
    class="space-y-3"
  >
    <USwitch
      v-if="b.hasCast.value"
      v-model="b.castOnly.value"
      :label="t('rehearsals.breakdown.cast-only')"
    />
    <div
      ref="grid"
      class="max-h-[70vh] overflow-auto rounded-md border border-default"
      @keydown="move"
    >
      <table class="w-max min-w-full border-separate border-spacing-0 text-sm">
        <caption class="sr-only">
          {{ t('rehearsals.breakdown.caption') }}
        </caption>
        <thead>
          <tr>
            <th
              scope="col"
              class="sticky start-0 top-0 z-30 border-e border-b border-default bg-default p-2 text-start font-medium"
            >
              {{ t('rehearsals.breakdown.unit') }}
            </th>
            <th
              scope="col"
              class="sticky top-0 z-20 border-b border-default bg-default p-2 text-end font-medium"
            >
              {{ t('rehearsals.breakdown.called') }}
            </th>
            <th
              v-for="p in b.columns.value"
              :key="p.accountId"
              scope="col"
              class="sticky top-0 z-20 border-b border-default bg-default p-1 align-bottom font-medium"
            >
              <UTooltip :text="p.positions">
                <span class="block max-h-36 rotate-180 px-1 text-start leading-tight [writing-mode:vertical-rl]">{{ p.name }}</span>
              </UTooltip>
            </th>
          </tr>
        </thead>
        <tbody
          v-for="g in groups"
          :key="g.key"
        >
          <tr v-if="g.label">
            <th
              :colspan="b.columns.value.length + 2"
              scope="colgroup"
              class="border-b border-default bg-muted p-0 text-start text-xs font-medium text-muted"
            >
              <span class="sticky start-0 inline-block px-2 py-1.5">{{ g.label }}</span>
            </th>
          </tr>
          <tr
            v-for="unit in g.units"
            :key="unit.id"
          >
            <th
              scope="row"
              class="sticky start-0 z-10 w-48 min-w-48 border-e border-b border-default bg-default p-2 text-start font-medium"
              :class="unit.state === 'cut' ? 'text-muted line-through' : ''"
            >
              <span>{{ unit.label }}</span>
              <span
                v-if="unit.name"
                class="ms-2 font-normal text-muted"
              >{{ unit.name }}</span>
            </th>
            <td class="border-b border-default p-2 text-end tabular-nums text-muted">
              {{ b.countOf(unit.id) }}
            </td>
            <td
              v-for="(p, col) in b.columns.value"
              :key="p.accountId"
              :data-cell="`${rowOf(unit.id)}:${col}`"
              class="border-b border-default p-1 text-center"
            >
              <UCheckbox
                :model-value="b.isIn(unit.id, p.accountId)"
                :disabled="!canManage || unit.state === 'cut' || b.saving.value === `${unit.id}:${p.accountId}`"
                :aria-label="t('rehearsals.breakdown.tick', { unit: unit.label, name: p.name })"
                class="justify-center"
                @update:model-value="b.toggle(unit.id, p.accountId)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
