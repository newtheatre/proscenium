<!-- One column on festival control (L1, AT-1): what is on now and inside of capacity, what starts
     next, and the way to its Live sheet. Amber at the warning share, red at capacity. -->
<script setup lang="ts">
import type { ControlTile } from '../../shared/control'

const props = defineProps<{ tile: ControlTile, counting: boolean }>()
const { t } = useT()
const { time } = useDates()

const border = computed(() => ({ warn: 'border-warning', full: 'border-error' } as Record<string, string>)[props.tile.state] ?? 'border-default')
const badge = computed(() => ({ warn: { color: 'warning' as const, label: t('festival.control.state.warn') }, full: { color: 'error' as const, label: t('festival.control.state.full') } })[props.tile.state as 'warn' | 'full'])
const figure = computed(() => {
  const { inside, capacity } = props.tile
  if (inside === null) return null
  return capacity ? t('festival.control.inside-of', { inside, capacity }) : t('festival.control.inside', { inside })
})
</script>

<template>
  <li
    class="flex flex-col gap-3 rounded-lg border-2 p-4"
    :class="border"
  >
    <div class="flex items-center justify-between gap-2">
      <span class="flex min-w-0 items-center gap-2">
        <span
          v-if="tile.colour"
          class="size-3 shrink-0"
          :style="{ backgroundColor: tile.colour }"
          aria-hidden="true"
        />
        <strong class="truncate text-lg">{{ tile.label }}</strong>
      </span>
      <UBadge
        v-if="badge"
        :color="badge.color"
        variant="subtle"
        :label="badge.label"
      />
    </div>
    <div class="flex flex-col gap-1">
      <template v-if="tile.now.length">
        <span
          v-for="item in tile.now"
          :key="item.id"
          class="truncate"
        >{{ item.title }}</span>
        <span
          v-if="figure"
          class="text-3xl font-semibold tabular-nums"
        >{{ figure }}</span>
        <span
          v-else-if="!counting"
          class="text-sm text-muted"
        >{{ t('festival.control.no-counts') }}</span>
      </template>
      <span
        v-else
        class="text-muted"
      >{{ t('festival.control.nothing-on') }}</span>
    </div>
    <p class="text-sm text-muted">
      {{ tile.next ? t('festival.control.next', { title: tile.next.title, time: time(tile.next.startsAt) }) : t('festival.control.no-next') }}
    </p>
    <ULink
      :to="`/live/festival/${encodeURIComponent(tile.spaceId)}`"
      class="mt-auto text-sm font-medium underline-offset-4 hover:underline"
    >
      {{ t('festival.control.open-sheet', { space: tile.label }) }}
    </ULink>
  </li>
</template>
