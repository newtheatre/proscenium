<!-- Tonight's figures on the board (front-of-house.tonight-figure): one tile each, a figure that needs
     attention drawn in the warning colour. -->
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
        class="rounded-lg border p-4"
        :class="f.state === 'attention' ? 'border-warning' : 'border-default'"
      >
        <dt class="text-sm text-muted">
          {{ figure.label(f.label) }}
        </dt>
        <dd
          class="text-2xl font-semibold tabular-nums"
          :class="f.state === 'unavailable' ? 'text-muted' : 'text-highlighted'"
        >
          {{ figure.value(f.value, f.unit) }}
        </dd>
      </div>
    </dl>
  </section>
</template>
