<!-- A festival day's timetable (P2, FE-02): a list on a phone and a grid on a wide screen, or either
     by choice; the choice and the day live in the address, so a view can be shared. -->
<script setup lang="ts">
import type { TimetableEntry } from '../../../../shared/timetable'

const { t } = useT()
const { dayNamed } = useDates()
const route = useRoute()
const slug = computed(() => String(route.params.slug))
const date = computed(() => String(route.params.date))
const { home, showPath } = await usePublicFestival(slug)
const { data } = await useAPI<{ day: string, entries: TimetableEntry[] }>(() => `/api/festival/public/${encodeURIComponent(slug.value)}/day/${date.value}`, { key: `festival:day:${slug.value}:${date.value}` })
if (!data.value) throw createError({ statusCode: 404, statusMessage: t('festival.public.not-found'), fatal: true })
const plan = useFestivalPlan(() => home.value.id, () => home.value.state === 'announced')
const day = computed(() => home.value.days.find(d => d.operatingDay === date.value))
const view = computed(() => route.query.view === 'grid' || route.query.view === 'list' ? route.query.view : null)
const views = computed(() => [
  { label: t('festival.public.view.list'), value: 'list', to: { query: { ...route.query, view: 'list' } } },
  { label: t('festival.public.view.grid'), value: 'grid', to: { query: { ...route.query, view: 'grid' } } },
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
      :current="date"
    />
    <p
      v-if="day?.note"
      class="mb-4"
    >
      {{ day.note }}
    </p>
    <div class="mb-4 flex gap-2">
      <UButton
        v-for="v in views"
        :key="v.value"
        :to="v.to"
        :label="v.label"
        :aria-current="view === v.value ? 'true' : undefined"
        :variant="view === v.value ? 'solid' : 'outline'"
        color="neutral"
        size="sm"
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
    <FestivalTimetableList
      v-if="data"
      :class="view === 'grid' ? 'hidden' : view === 'list' ? '' : 'lg:hidden'"
      :entries="data.entries"
      :columns="home.columns"
      :show-path="showPath"
      :star-of="plan.starOf"
      @star="plan.toggle"
    />
    <FestivalTimetableGrid
      v-if="data && data.entries.length"
      :class="view === 'grid' ? '' : view === 'list' ? 'hidden' : 'hidden lg:block'"
      :entries="data.entries"
      :columns="home.columns"
      :day="day"
      :show-path="showPath"
      :star-of="plan.starOf"
      @star="plan.toggle"
    />
  </PageFrame>
</template>
