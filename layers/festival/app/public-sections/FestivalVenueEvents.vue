<!-- A venue's events in the current festival, by day (P12, TT-11), on the public site's venue page. -->
<script setup lang="ts">
import type { VenueEvents } from '../../shared/site'

const props = defineProps<{ venueId: string }>()
const { t } = useT()
const { dayNamed, time } = useDates()
const { data } = await useAPI<VenueEvents>(() => `/api/festival/public/site/venues/${encodeURIComponent(props.venueId)}`, { key: `festival:site:venue:${props.venueId}` })
</script>

<template>
  <section
    v-if="data?.festival && data.days.length"
    aria-labelledby="festival-venue-heading"
    class="space-y-4"
  >
    <h2
      id="festival-venue-heading"
      class="text-lg font-semibold text-highlighted"
    >
      {{ t('festival.site.venue.heading', { festival: data.festival.name }) }}
    </h2>
    <div
      v-for="d in data.days"
      :key="d.day"
      class="space-y-1"
    >
      <h3 class="font-medium">
        <ULink :to="`/events?day=${d.day}`">
          {{ dayNamed(d.day) }}
        </ULink>
      </h3>
      <ul class="space-y-1">
        <li
          v-for="e in d.entries"
          :key="e.id"
        >
          <span class="tabular-nums text-muted">{{ time(e.startsAt) }}</span>
          <ULink
            :to="`/events/${e.productionSlug}`"
            class="ms-2 font-medium"
          >
            {{ e.title }}
          </ULink>
          <span class="text-muted">, {{ e.space }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>
