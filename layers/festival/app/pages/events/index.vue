<!-- Events (P9, TT-11): the current festival's timetable on a festival site, one day at a time
     (?day=<date>), today's while it runs. On a theatre site it goes to the festival's own address (TT-13). -->
<script setup lang="ts">
const { t } = useT()
const route = useRoute()
const current = await useCurrentFestival()
const festival = computed(() => current.value.festival)
// A festival site before its first festival is announced says so, rather than answering not found.
const waiting = computed(() => !festival.value && current.value.shape === 'festival')
if (!festival.value && !waiting.value) throw createError({ statusCode: 404, statusMessage: t('festival.public.not-found'), fatal: true })
if (festival.value && current.value.shape !== 'festival') await navigateTo(`/festival/${festival.value.slug}`, { redirectCode: 302, replace: true })
const { home } = festival.value ? await usePublicFestival(() => festival.value!.slug) : { home: ref(null) }
const asked = computed(() => typeof route.query.day === 'string' ? route.query.day : null)
const date = computed(() => home.value ? home.value.days.find(d => d.operatingDay === asked.value)?.operatingDay ?? home.value.opensOn ?? home.value.days[0]?.operatingDay ?? null : null)
const dayLink = (day: string) => `/events?day=${day}`
</script>

<template>
  <FestivalDay
    v-if="home && date"
    :key="date"
    :slug="home.slug"
    :date="date"
    :day-link="dayLink"
  />
  <PageFrame
    v-else
    :title="home?.name ?? t('festival.site.menu.events')"
  >
    <EmptyState
      icon="i-lucide-calendar-x"
      :title="home ? t('festival.site.no-days') : t('festival.site.none-yet.title')"
      :description="home ? undefined : t('festival.site.none-yet.description')"
    />
  </PageFrame>
</template>
