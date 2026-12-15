<!-- The Tonight hub: tonight's performances, each a section with its start time, when latecomers are
     let in and the figures modules give for it (core.tonight-figure), read again while the hub is open
     (on a dark day, when the next performance is); then the live menu's entries, one large tile each,
     so a module that brings live screens adds its own tile. Performances are the operating day's. -->
<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core'

interface Figure { id: string, label: string, value: string | number | null, state: 'ok' | 'attention' | 'unavailable', unit?: string, to?: string }
interface Performance { id: string, title: string, label: string | null, startsAt: number, venue: string, latecomers?: string, figures: Figure[] }

const REFRESH = 30_000 // not-policy: how often the figures are read again

const { t, te } = useT()
const { time, dayBrief } = useDates()
const { money, isCurrency } = useMoneyText()
const { data: navigation } = await useNavigation('live')
// The Practise button (PM-12): shown only to someone a training course opens a scenario to, and never inside practice.
const { framed } = usePractising()
const { data: practice } = usePracticeList()
const canPractise = computed(() => !framed.value && !!practice.value?.enabled && practice.value.scenarios.length > 0)
const tiles = computed(() => navigation.value?.items ?? [])
const { data: tonight, refresh } = await useAPI<{ performances: Performance[], next?: { title: string, label: string | null, startsAt: number, venue: string } | null }>('/api/core/live/tonight', { key: 'core:live:tonight', default: () => ({ performances: [], next: null }) })
// The figures move all night (sold, in, still to come), so the hub reads them again while open.
useIntervalFn(() => { void refresh() }, REFRESH)
const performances = computed(() => tonight.value?.performances ?? [])
const next = computed(() => tonight.value?.next ?? null)

// A label is translated when the catalogue has it; a value whose unit is a currency is money in minor units.
const labelOf = (text: string) => (te(text) ? t(text) : text)
function valueOf(f: Figure): string {
  if (f.value === null || f.state === 'unavailable') return t('core.live.figure-unavailable')
  if (typeof f.value === 'number' && isCurrency(f.unit)) return money(f.value, f.unit)
  return f.unit ? `${f.value} ${f.unit}` : String(f.value)
}
const factsOf = (p: Performance) => p.figures.map(f => ({ label: labelOf(f.label), value: valueOf(f), ...f.to ? { to: f.to } : {}, ...f.state === 'attention' ? { tone: 'warning' as const } : {} }))
</script>

<template>
  <PageLive :title="t('core.live.title')">
    <div class="flex flex-col gap-6">
      <template v-if="tiles.length">
        <div
          v-if="performances.length"
          class="grid grid-cols-1 gap-3 lg:grid-cols-2"
        >
          <PageSection
            v-for="p in performances"
            :key="p.id"
            :title="[p.title, p.label].filter(Boolean).join(', ')"
            :description="p.venue"
          >
            <template #actions>
              <span class="shrink-0 text-2xl font-semibold tabular-nums">{{ time(p.startsAt) }}</span>
            </template>
            <LatecomersNote
              v-if="p.latecomers"
              :rule="p.latecomers"
              staff
            />
            <FactStrip
              v-if="p.figures.length"
              :facts="factsOf(p)"
            />
          </PageSection>
        </div>
        <PageSection
          v-else
          :title="t('core.live.performances')"
        >
          <p class="text-muted">
            {{ t('core.live.no-performances') }}
          </p>
          <p
            v-if="next"
            class="text-lg"
          >
            {{ t('core.live.next', { title: [next.title, next.label].filter(Boolean).join(', '), when: `${dayBrief(next.startsAt)}, ${time(next.startsAt)}`, venue: next.venue }) }}
          </p>
        </PageSection>
      </template>
      <section
        v-if="tiles.length"
        aria-labelledby="tonight-screens"
        class="flex flex-col gap-3"
      >
        <h2
          id="tonight-screens"
          class="text-sm font-semibold text-muted"
        >
          {{ t('core.live.screens') }}
        </h2>
        <ul class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <li
            v-for="tile in tiles"
            :key="tile.id"
          >
            <UButton
              :to="tile.to"
              :icon="tile.icon"
              :label="t(tile.label)"
              color="neutral"
              variant="outline"
              size="xl"
              block
              class="min-h-16 justify-start text-lg"
            >
              <template
                v-if="tile.count"
                #trailing
              >
                <UBadge
                  :label="String(tile.count)"
                  size="lg"
                  class="ms-auto"
                />
              </template>
            </UButton>
          </li>
        </ul>
      </section>
      <EmptyState
        v-else
        icon="i-lucide-moon"
        :title="t('core.live.empty.title')"
        :description="t('core.live.empty.description')"
      />
      <UButton
        v-if="canPractise"
        to="/practice"
        icon="i-lucide-graduation-cap"
        color="neutral"
        variant="ghost"
        size="xl"
        class="self-start"
        :label="t('core.practice.practise')"
      />
    </div>
  </PageLive>
</template>
