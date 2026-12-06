<!-- My plan (P5, PL-1 to PL-3): the events starred in one festival, by day, with clashes beside
     both events. Signed out it lives on this device, with an offer to sign in and keep it. -->
<script setup lang="ts">
import { clashesOf } from '../../../../shared/plan'
import type { TimetableEntry } from '../../../../shared/timetable'

const { t } = useT()
const { dayNamed } = useDates()
const route = useRoute()
const { viewer } = useViewer()
const slug = computed(() => String(route.params.slug))
const { home, showPath } = await usePublicFestival(slug)
const plan = useFestivalPlan(() => home.value.id, () => home.value.state === 'announced')
const { data } = await useAPI<{ entries: TimetableEntry[] }>(() => `/api/festival/public/${encodeURIComponent(slug.value)}/events`, { key: `festival:events:${slug.value}` })

const mine = computed(() => (data.value?.entries ?? []).filter(e => plan.has(e.id)))
const clashes = computed(() => clashesOf(mine.value, home.value.travelMs))
const byDay = computed(() => home.value.days
  .map(d => ({ day: d, entries: mine.value.filter(e => e.day === d.operatingDay) }))
  .filter(g => g.entries.length))
const titleOf = (id: string) => mine.value.find(e => e.id === id)?.title ?? ''
const clashNote = (id: string) => (clashes.value.with.get(id) ?? []).map(titleOf).join(', ')
const hasFeed = computed(() => viewer.value.navigation.some(n => n.id === 'calendar-feed.mine'))

useSeoMeta({ title: () => `${t('festival.plan.title')} · ${home.value.name}` })
</script>

<template>
  <PageFrame
    :title="t('festival.plan.title')"
    :description="mine.length ? `${t('festival.plan.events', { count: mine.length })}, ${t('festival.plan.clashes', { count: clashes.pairs })}` : undefined"
    :trail="[{ label: home.name, to: `/festival/${home.slug}` }]"
  >
    <template
      v-if="plan.signedIn.value && hasFeed"
      #primary
    >
      <UButton
        to="/account/calendar"
        icon="i-lucide-calendar-sync"
        color="neutral"
        variant="outline"
        :label="t('festival.plan.calendar')"
      />
    </template>
    <FestivalPublicNotes
      :preview="home.preview"
      :time-zone="home.timeZone"
    />
    <UAlert
      v-if="!plan.signedIn.value"
      class="mb-4"
      icon="i-lucide-smartphone"
      :title="t('festival.plan.device.title')"
      :description="t('festival.plan.device.description')"
      :actions="[{ label: t('festival.plan.device.sign-in'), to: { path: '/sign-in', query: { next: route.fullPath } } }]"
    />
    <UAlert
      v-else-if="plan.device.value.length"
      class="mb-4"
      color="info"
      variant="subtle"
      icon="i-lucide-smartphone"
      :title="t('festival.plan.keep.title', { count: plan.device.value.length })"
      :actions="[
        { label: t('festival.plan.keep.yes'), onClick: () => plan.answerDevice(true) },
        { label: t('festival.plan.keep.no'), color: 'neutral', variant: 'ghost', onClick: () => plan.answerDevice(false) },
      ]"
    />
    <EmptyState
      v-if="!mine.length"
      icon="i-lucide-star"
      :title="t('festival.plan.empty.title')"
      :description="t('festival.plan.empty.description')"
      :action="home.opensOn ? { label: t('festival.public.see-timetable'), to: `/festival/${home.slug}/${home.opensOn}` } : undefined"
    />
    <div
      v-else
      class="space-y-6"
    >
      <PageSection
        v-for="g in byDay"
        :key="g.day.operatingDay"
        :title="g.day.label ?? dayNamed(g.day.operatingDay)"
      >
        <ul class="divide-y divide-default">
          <li
            v-for="e in g.entries"
            :key="e.id"
            class="py-2"
          >
            <FestivalEntryLine
              :entry="e"
              :to="showPath(e.productionSlug)"
              :starred="plan.starOf(e)"
              @star="plan.toggle(e.id)"
            />
            <p
              v-if="clashNote(e.id)"
              class="ms-13 mt-1 flex items-center gap-1 text-sm text-warning"
            >
              <UIcon
                name="i-lucide-triangle-alert"
                class="size-4"
              />
              {{ t('festival.plan.clash', { titles: clashNote(e.id) }) }}
            </p>
          </li>
        </ul>
      </PageSection>
    </div>
  </PageFrame>
</template>
