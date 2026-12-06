<!-- The console home card for room booking requests this person may decide (core.home-card): how many
     wait, the three that start soonest, a series once (A7), each opening the booking where it can be decided. -->
<script setup lang="ts">
interface Waiting { id: string, title: string, bookableName: string, startsAt: number, endsAt: number, seriesId: string | null, own: boolean, urgent: boolean }

defineProps<{ count?: number }>()
const { t } = useT()
const dates = useDates()
const { data } = await useAPI<{ requests: Waiting[] }>('/api/spaces/requests', { key: 'spaces:requests' })
const soonest = computed(() => onePerSeries((data.value?.requests ?? []).filter(r => !r.own)).map(r => ({
  id: r.id,
  title: r.title,
  detail: [dates.range(r.startsAt, r.endsAt, 'dateTime'), r.bookableName, r.urgent ? t('spaces.requests.urgent') : null].filter(Boolean).join(' · '),
  to: `/members/spaces/bookings/${encodeURIComponent(r.id)}`,
})))
</script>

<template>
  <HomeCardLink
    :text="t('spaces.home-card.title', { count: count ?? 0 })"
    to="/console/spaces/requests"
    :action="t('spaces.home-card.all')"
  >
    <HomeCardList :items="soonest" />
  </HomeCardLink>
</template>
