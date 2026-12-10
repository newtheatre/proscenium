<!-- A home page's queue (UI-16): modules' cards in bands, overdue, then today, then information. With
     `list` (the console home, UI-43) they are rows of one list, "Waiting for you", most urgent first.
     The page draws nothing here when nothing is waiting. -->
<script setup lang="ts">
export interface HomeCard { id: string, component: string, urgency: 'overdue' | 'today' | 'info', count?: number }

const props = defineProps<{ cards: HomeCard[], list?: boolean }>()
const { t } = useT()

// A component no one answers to is left out rather than breaking the page.
const resolved = computed(() => props.cards.flatMap((c) => {
  const component = resolveComponent(c.component)
  if (typeof component !== 'string') return [{ ...c, component }]
  // A card a module names but no `app/home-cards` file answers to would otherwise vanish without a trace.
  if (import.meta.dev) console.warn(`[home] The card "${c.id}" names the component "${c.component}", which is not registered. Put it in a layer's app/home-cards folder.`)
  return []
}))
const bands = computed(() => (['overdue', 'today', 'info'] as const)
  .map(urgency => ({ urgency, cards: resolved.value.filter(c => c.urgency === urgency) }))
  .filter(b => b.cards.length))
const waiting = computed(() => resolved.value.reduce((sum, c) => sum + (c.count ?? 0), 0))
provide(HOME_ROW, props.list)
</script>

<template>
  <section
    v-if="list && resolved.length"
    aria-labelledby="home-waiting"
  >
    <h2
      id="home-waiting"
      class="mb-3 flex items-center gap-2 text-lg font-semibold text-highlighted"
    >
      {{ t('core.home.waiting') }}
      <UBadge
        v-if="waiting"
        :label="String(waiting)"
        color="neutral"
        variant="subtle"
      />
    </h2>
    <RecordList labelled-by="home-waiting">
      <li
        v-for="card in bands.flatMap(b => b.cards)"
        :key="card.id"
        class="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3"
      >
        <div class="min-w-0 flex-1 max-sm:basis-full">
          <component
            :is="card.component"
            :count="card.count"
          />
        </div>
        <UBadge
          v-if="card.urgency !== 'today'"
          :label="t(`core.home.${card.urgency}`)"
          :color="card.urgency === 'overdue' ? 'error' : 'neutral'"
          variant="subtle"
          class="max-sm:order-first"
        />
      </li>
    </RecordList>
  </section>
  <div
    v-else-if="bands.length"
    class="space-y-8"
  >
    <section
      v-for="band in bands"
      :key="band.urgency"
      :aria-labelledby="`home-${band.urgency}`"
    >
      <h2
        :id="`home-${band.urgency}`"
        class="mb-3 text-sm font-semibold text-muted"
      >
        {{ t(`core.home.${band.urgency}`) }}
      </h2>
      <ul class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        <li
          v-for="c in band.cards"
          :key="c.id"
          class="rounded-lg border border-default p-4"
        >
          <component
            :is="c.component"
            :count="c.count"
          />
        </li>
      </ul>
    </section>
  </div>
</template>
