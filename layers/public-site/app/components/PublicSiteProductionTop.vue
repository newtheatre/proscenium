<!-- A production page's top (C-39): the spotlight's dark band with the poster, the show's facts
     and its next dates, with one date's booking action or a button down to the dates panel. -->
<script setup lang="ts">
const props = defineProps<{ production: ShowPage }>()
const { t } = useT()
const { dateTime, span, language } = useDates()

const priceLine = computed(() => props.production.price ? priceSummary(props.production.price, t, language.value) : '')
const length = computed(() => {
  const p = props.production
  if (!p.runningMinutes) return null
  const hours = Math.floor(p.runningMinutes / 60) // not-policy: minutes in an hour
  const minutes = p.runningMinutes % 60 // not-policy: minutes in an hour
  const parts = [hours ? t('public-site.production.hours', { count: hours }) : '', minutes ? t('public-site.production.minutes', { count: minutes }) : ''].filter(Boolean).join(' ')
  return p.intervalCount ? t('public-site.production.with-intervals', { length: parts, count: p.intervalCount }) : parts
})
// Each venue's name links to its page where the venue is public; the rest of the line follows.
const places = computed(() => {
  const known = new Map((props.production.venues ?? []).map(v => [v.id, v]))
  const seen = new Map<string, { name: string, slug: string | null }>()
  for (const p of props.production.performances) if (!seen.has(p.venue.id)) seen.set(p.venue.id, { name: p.venue.name, slug: known.has(p.venue.id) ? p.venue.slug : null })
  return [...seen.values()]
})
// The top's facts (concept A, "Spotlight", chosen by Matt on 19 November 2026): each shown only when known.
const runs = computed(() => {
  const on = props.production.performances.filter(p => p.state !== 'cancelled')
  return on.length ? span(on[0]!.startsAt, on.at(-1)!.startsAt) : ''
})
const facts = computed(() => [
  { label: t('public-site.production.fact-dates'), value: runs.value },
  { label: t('public-site.production.fact-length'), value: length.value },
  { label: t('public-site.production.fact-tickets'), value: priceLine.value },
  { label: t('public-site.production.fact-guidance'), value: props.production.ageGuidance },
].filter(f => f.value))
// The season links to its page; the category is a plain word, as it has no page.
const eyebrow = computed(() => !!(props.production.season || props.production.category))

const dates = computed(() => props.production.performances)
// On a phone the date buttons already book every date when there are few, so the jump button would be a third way in.
const SHOWN = 4 // not-policy: how many date buttons the top shows
const now = useRenderedNow()
const comingDates = computed(() => dates.value.filter(d => d.state === 'scheduled' && d.startsAt >= now.value).length)
const allDatesShown = computed(() => comingDates.value > 0 && comingDates.value <= SHOWN)
const only = computed(() => (dates.value.length === 1 && dates.value[0]!.state === 'scheduled' ? dates.value[0] : null))
</script>

<template>
  <section
    class="public-show-top dark bg-default text-default"
    aria-labelledby="show-title"
  >
    <UContainer :class="['grid gap-x-4 gap-y-5 py-6 sm:gap-x-8 sm:py-10 lg:gap-x-12 lg:py-14', production.poster ? 'grid-cols-[6rem_minmax(0,1fr)] sm:grid-cols-[12rem_minmax(0,1fr)] lg:grid-cols-[17.5rem_minmax(0,1fr)]' : '']">
      <img
        v-if="production.poster"
        :src="production.poster.url"
        :alt="production.poster.alt"
        :width="production.poster.width ?? undefined"
        :height="production.poster.height ?? undefined"
        class="public-show-poster aspect-[2/3] w-full rounded-md object-cover sm:row-span-2"
      >
      <header class="min-w-0 space-y-2 self-center sm:self-end">
        <p
          v-if="eyebrow"
          class="text-sm font-semibold tracking-wider text-primary uppercase"
        >
          <NuxtLink
            v-if="production.season"
            :to="`/seasons/${production.season.slug}`"
            class="hover:underline focus-visible:underline"
          >{{ production.season.name }}</NuxtLink>
          <template v-if="production.season && production.category">
            ·
          </template>
          <template v-if="production.category">
            {{ production.category.label }}
          </template>
        </p>
        <h1
          id="show-title"
          class="public-show-title text-3xl font-bold text-highlighted text-balance sm:text-5xl"
        >
          {{ production.title }}
        </h1>
        <p
          v-if="production.subtitle"
          class="text-lg text-toned"
        >
          {{ production.subtitle }}
        </p>
        <PublicSiteBillingLines
          :lines="production.lines ?? []"
          placement="under-title"
        />
        <UBadge
          v-if="production.state === 'cancelled'"
          color="error"
          variant="subtle"
          :label="t('public-site.production.cancelled')"
        />
      </header>

      <div :class="['min-w-0 space-y-5', production.poster ? 'col-span-2 sm:col-span-1 sm:col-start-2' : '']">
        <MarkdownText
          v-if="production.summary"
          :text="production.summary"
          class="max-w-2xl text-toned"
        />
        <p
          v-if="production.companyName"
          class="text-sm text-muted"
        >
          {{ t('public-site.production.presented-by', { company: production.companyName }) }}
        </p>
        <div
          v-if="production.collections?.length"
          class="flex flex-wrap items-center gap-2"
        >
          <span class="text-sm text-muted">{{ t('public-site.production.part-of') }}</span>
          <CollectionChip
            v-for="c in production.collections"
            :key="c.id"
            :name="c.name"
            :colour="c.colour"
            :to="`/collections/${c.slug}`"
          />
        </div>
        <dl
          v-if="facts.length"
          class="grid grid-cols-2 gap-x-6 gap-y-4 xl:grid-cols-4"
        >
          <div
            v-for="f in facts"
            :key="f.label"
          >
            <dt class="text-sm text-muted">
              {{ f.label }}
            </dt>
            <dd class="font-medium">
              {{ f.value }}
            </dd>
          </div>
        </dl>
        <p
          v-if="places.length"
          class="text-sm text-muted"
        >
          <span
            v-for="(v, i) in places"
            :key="v.name"
          ><ULink
            v-if="v.slug"
            :to="`/venues/${v.slug}`"
            class="text-default underline underline-offset-2 hover:text-primary"
          >{{ v.name }}</ULink><span v-else>{{ v.name }}</span><span v-if="i < places.length - 1">, </span></span>
        </p>
        <PublicSiteDateButtons
          v-if="!only"
          :performances="dates"
          :shown="SHOWN"
          :title="production.title"
          more="#dates"
        />
        <div class="public-show-actions flex flex-wrap items-center gap-3">
          <PublicSiteBookingButton
            v-if="only"
            :booking="only.booking"
            :when="dateTime(only.startsAt)"
            :company="production.companyName"
            :title="production.title"
            :turn-up="production.freeTurnUp"
            size="lg"
            class="justify-start"
          />
          <span
            v-else-if="production.freeTurnUp && dates.some(d => d.state === 'scheduled' && !d.booking)"
            class="font-medium"
          >{{ t('public-site.booking.turn-up') }}</span>
          <UButton
            v-else-if="dates.some(d => d.state === 'scheduled')"
            to="#dates"
            :label="t('public-site.production.book')"
            trailing-icon="i-lucide-arrow-down"
            size="lg"
            :class="['public-show-book', allDatesShown ? 'max-sm:hidden' : '']"
          />
        </div>
      </div>
    </UContainer>
  </section>
</template>
