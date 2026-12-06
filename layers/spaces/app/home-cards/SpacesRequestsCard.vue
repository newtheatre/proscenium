<!-- The console home card for room booking requests this person may decide (core.home-card): how many
     wait, the three that start soonest, a series once (A7), each opening the booking where it can be decided. -->
<script setup lang="ts">
interface Waiting { id: string, title: string, bookableName: string, startsAt: number, endsAt: number, seriesId: string | null, own: boolean, urgent: boolean }

const SHOWN = 3 // not-policy: as the other home cards
defineProps<{ count?: number }>()
const { t } = useT()
const dates = useDates()
const { data } = await useAPI<{ requests: Waiting[] }>('/api/spaces/requests', { key: 'spaces:requests' })
const soonest = computed(() => onePerSeries((data.value?.requests ?? []).filter(r => !r.own)).slice(0, SHOWN))
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('spaces.home-card.title', { count: count ?? 0 }) }}
    </p>
    <ul class="space-y-2">
      <li
        v-for="r in soonest"
        :key="r.id"
      >
        <NuxtLink
          :to="`/members/spaces/bookings/${encodeURIComponent(r.id)}`"
          class="block rounded-md outline-primary hover:bg-elevated focus-visible:outline-2"
        >
          <span class="block text-sm font-medium">{{ r.title }}</span>
          <span class="block text-xs text-muted">{{ [dates.range(r.startsAt, r.endsAt, 'dateTime'), r.bookableName, r.urgent ? t('spaces.requests.urgent') : null].filter(Boolean).join(' · ') }}</span>
        </NuxtLink>
      </li>
    </ul>
    <UButton
      to="/console/spaces/requests"
      :label="t('spaces.home-card.all')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
