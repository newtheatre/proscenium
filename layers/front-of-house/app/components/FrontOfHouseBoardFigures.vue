<!-- Tonight's figures on the board (front-of-house.tonight-figure): one tile each, a figure that needs
     attention drawn in the warning colour. A figure with a source (the door, the till) is a link to it. -->
<script setup lang="ts">
export interface BoardFigure { id: string, label: string, value: string | number | null, state: 'ok' | 'attention' | 'unavailable', to?: string, unit?: string }

defineProps<{ figures: BoardFigure[] }>()
const { t } = useT()
const figure = useFigureValue()
</script>

<template>
  <section aria-labelledby="fh-board-figures">
    <h2
      id="fh-board-figures"
      class="mb-3 text-sm font-semibold text-muted"
    >
      {{ t('front-of-house.live.figures') }}
    </h2>
    <dl class="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div
        v-for="f in figures"
        :key="f.id"
        class="relative rounded-lg border p-4"
        :class="[f.state === 'attention' ? 'border-warning' : 'border-default', f.to ? 'hover:bg-elevated/50 focus-within:ring-2 focus-within:ring-primary' : undefined]"
      >
        <dt class="flex items-center justify-between gap-2 text-sm text-muted">
          {{ figure.label(f.label) }}
          <UIcon
            v-if="f.to"
            name="i-lucide-arrow-up-right"
            class="size-4 shrink-0"
            aria-hidden="true"
          />
        </dt>
        <dd
          class="text-2xl font-semibold tabular-nums"
          :class="f.state === 'unavailable' ? 'text-muted' : 'text-highlighted'"
        >
          <!-- The link covers the whole tile, so the tile is one large target and the list stays a list. -->
          <NuxtLink
            v-if="f.to"
            :to="f.to"
            :aria-label="t('front-of-house.live.figure-link', { label: figure.label(f.label), value: figure.value(f.value, f.unit) })"
            class="outline-none after:absolute after:inset-0 after:rounded-lg"
          >
            {{ figure.value(f.value, f.unit) }}
          </NuxtLink>
          <template v-else>
            {{ figure.value(f.value, f.unit) }}
          </template>
        </dd>
      </div>
    </dl>
  </section>
</template>
