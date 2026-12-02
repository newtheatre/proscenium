<!-- Where a production plays: each venue with its address and access, linking to its page. -->
<script setup lang="ts">
defineProps<{ venues: ShowPageVenue[] }>()
const { t } = useT()
const addressOf = (v: ShowPageVenue) => [...v.address.lines, [v.address.locality, v.address.postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ')
</script>

<template>
  <section
    v-if="venues.length"
    aria-labelledby="venue-heading"
    class="space-y-3"
  >
    <h2
      id="venue-heading"
      class="text-lg font-semibold text-highlighted"
    >
      {{ t('public-site.production.venue-heading') }}
    </h2>
    <div
      v-for="v in venues"
      :key="v.id"
      class="space-y-2"
    >
      <p>
        <ULink
          :to="`/venues/${v.slug}`"
          class="font-medium text-highlighted underline underline-offset-2 hover:text-primary"
        >
          {{ v.name }}
        </ULink>
      </p>
      <p
        v-if="addressOf(v)"
        class="text-sm text-muted"
      >
        {{ addressOf(v) }}
      </p>
      <ul
        v-if="v.access.length"
        class="flex flex-wrap gap-1"
        :aria-label="t('public-site.venue.access')"
      >
        <li
          v-for="a in v.access"
          :key="a.termId"
        >
          <UBadge
            :label="a.label"
            :icon="a.icon ?? 'i-lucide-check'"
            color="neutral"
            variant="outline"
            size="sm"
          />
        </li>
      </ul>
      <UButton
        :to="`/venues/${v.slug}`"
        :label="t('public-site.production.venue-more', { venue: v.name })"
        trailing-icon="i-lucide-arrow-right"
        color="neutral"
        variant="link"
        size="sm"
        class="px-0"
      />
    </div>
  </section>
</template>
