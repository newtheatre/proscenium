<!-- A festival day's timetable (P2, FE-02; on a festival site P9 at /events): a list on a phone and a grid on a wide screen, or either
     by choice; the choice and the day live in the address, so a view can be shared. -->
<script setup lang="ts">
import { filtersFromQuery, filtersToQuery, matches, NO_FILTERS } from '../../shared/filters'
import type { TimetableFilters } from '../../shared/filters'
import type { TimetableEntry } from '../../shared/timetable'

const { t } = useT()
const { dayNamed } = useDates()
const props = defineProps<{ slug: string, date: string, dayLink?: (day: string) => string }>()
const route = useRoute()
const slug = computed(() => props.slug)
const date = computed(() => props.date)
const { home, showPath } = await usePublicFestival(slug)
const { data } = await useAPI<{ day: string, entries: TimetableEntry[] }>(() => `/api/festival/public/${encodeURIComponent(slug.value)}/day/${date.value}`, { key: `festival:day:${slug.value}:${date.value}` })
if (!data.value) throw createError({ statusCode: 404, statusMessage: t('festival.public.not-found'), fatal: true })
const plan = useFestivalPlan(() => home.value.id, () => home.value.state === 'announced')
const day = computed(() => home.value.days.find(d => d.operatingDay === date.value))
const view = computed(() => route.query.view === 'grid' || route.query.view === 'list' ? route.query.view : null)
const router = useRouter()
const FILTER_KEYS = Object.keys(filtersToQuery(filtersFromQuery({})))
const filters = computed<TimetableFilters>({
  get: () => filtersFromQuery(route.query),
  set: (f) => {
    const rest = Object.fromEntries(Object.entries(route.query).filter(([k]) => !FILTER_KEYS.includes(k)))
    router.replace({ query: { ...rest, ...filtersToQuery(f) } })
  },
})
const shown = computed(() => (data.value?.entries ?? []).filter(e => matches(e, filters.value)))
const views = computed(() => [
  { label: t('festival.public.view.list'), value: 'list', icon: 'i-lucide-list' },
  { label: t('festival.public.view.grid'), value: 'grid', icon: 'i-lucide-calendar-range' },
])

useSeoMeta({ title: () => `${day.value?.label ?? dayNamed(date.value)} · ${home.value.name}` })
</script>

<template>
  <PageFrame
    :title="day?.label ?? dayNamed(date)"
    :description="day?.label ? dayNamed(date) : undefined"
    :trail="[{ label: home.name, to: `/festival/${home.slug}` }]"
    width="full"
  >
    <FestivalPublicNotes
      :preview="home.preview"
      :time-zone="home.timeZone"
    />
    <FestivalDayNav
      :slug="home.slug"
      :days="home.days"
      :day-link="dayLink"
      :current="date"
    />
    <p
      v-if="day?.note"
      class="mb-4"
    >
      {{ day.note }}
    </p>
    <div class="mb-4 flex gap-2">
      <UToggleGroup
        :model-value="view ?? undefined"
        :items="views"
        :aria-label="t('festival.public.view.label')"
        attached
        color="neutral"
        variant="outline"
        active-color="neutral"
        active-variant="solid"
        size="sm"
        @update:model-value="v => router.replace({ query: { ...route.query, view: typeof v === 'string' ? v : undefined } })"
      />
      <UButton
        :to="`/festival/${home.slug}/plan`"
        :label="t('festival.public.my-plan')"
        icon="i-lucide-star"
        color="neutral"
        variant="ghost"
        size="sm"
        class="ms-auto"
      />
    </div>
    <FestivalFilters
      v-if="data?.entries.length"
      v-model="filters"
      :entries="data.entries"
      :columns="home.columns"
      :shown="shown.length"
    />
    <FestivalTimetableList
      v-if="data"
      :class="!shown.length || view === 'list' ? '' : view === 'grid' ? 'hidden' : 'lg:hidden'"
      :entries="shown"
      :columns="home.columns"
      :show-path="showPath"
      :star-of="plan.starOf"
      :filtered="shown.length < data.entries.length"
      @star="plan.toggle"
      @clear="filters = { ...NO_FILTERS }"
    />
    <FestivalTimetableGrid
      v-if="data && shown.length"
      :class="view === 'grid' ? '' : view === 'list' ? 'hidden' : 'hidden lg:block'"
      :entries="shown"
      :columns="home.columns"
      :day="day"
      :show-path="showPath"
      :star-of="plan.starOf"
      @star="plan.toggle"
    />
  </PageFrame>
</template>
