<!-- A production's public page (C-39, core domain specification part 5, wireframe W1): the poster,
     what it is, its advisories one press away, every public date with its booking action, the cast
     and team, and the photos. It lives at /whats-on/<slug> while current and /shows/<slug> once past
     (C-46); an old slug or the other prefix redirects to the right address. A cancelled date stays,
     struck through, until it has passed. The dates panel says when latecomers are let in, and a date
     that differs says so. It carries event data search engines read, and a social card. The top is
     the spotlight's dark band with the show's facts and next dates (docs/kit/interface.md). -->
<script setup lang="ts">
const props = defineProps<{ slug: string, prefix: string }>()
const { t } = useT()
const { dateTime } = useDates()

const { data } = await useAPI<ShowPage | { moved: string }>(() => `/api/public-site/productions/${encodeURIComponent(props.slug)}`, { key: `public-site:production:${props.slug}` })
if (!data.value) throw createError({ statusCode: 404, statusMessage: t('public-site.production.not-found'), fatal: true })
// An old slug, or a current show under /shows (or a past one under /whats-on), goes to its address.
// Both redirects are temporary (C-46): a show moves to /shows when it closes, and back if a date is added.
// While a module moves production pages (C-73), every show lives under its base instead.
const moved = 'moved' in data.value ? data.value.moved : null
const here = 'moved' in data.value ? null : data.value
const prefix = here ? (here.base || (here.past ? 'shows' : 'whats-on')) : props.prefix
if (moved || prefix !== props.prefix) await navigateTo(`/${prefix}/${moved ?? props.slug}`, { replace: true, redirectCode: 302 })
const production = computed(() => (data.value && !('moved' in data.value) ? data.value : null))
const { word } = usePublicWords(() => production.value?.wording)
// VL5: a page with a player lets frames come only from those players' origins; other pages add nothing.
useVideoFrames((production.value?.performances ?? []).flatMap(p => p.video?.playable ? [p.video.host] : []))
const dates = computed(() => production.value?.performances ?? [])
// The dates and tickets panel: beside the story from lg, sticky; on a phone, after the guidance, with
// a button by the title that jumps to it.
const hasPanel = computed(() => !!production.value && (dates.value.length > 0 || !production.value.past || (production.value.venues?.length ?? 0) > 0))

// The social card and the event data search engines read (schema.org TheaterEvent, one per date).
const origin = useRequestURL().origin
const absolute = (url: string) => new URL(url, origin).toString()
useSeoMeta({
  title: () => production.value?.title ?? '',
  description: () => markdownText(production.value?.summary) || undefined,
  ogTitle: () => production.value?.title ?? '',
  ogDescription: () => markdownText(production.value?.summary) || undefined,
  ogType: 'website',
  ogUrl: () => absolute(`/${prefix}/${props.slug}`),
  ogImage: () => (production.value?.poster ? absolute(production.value.poster.url) : undefined),
  ogImageAlt: () => production.value?.poster?.alt || undefined,
  twitterCard: () => (production.value?.poster ? 'summary_large_image' : 'summary'),
})
useHead(() => {
  const p = production.value
  if (!p) return {}
  const events = p.performances.map(f => ({
    '@context': 'https://schema.org',
    '@type': 'TheaterEvent',
    'name': p.title,
    'description': markdownText(p.summary) || undefined,
    'startDate': new Date(f.startsAt).toISOString(),
    'endDate': new Date(f.endsAt).toISOString(),
    'eventStatus': f.state === 'cancelled' ? 'https://schema.org/EventCancelled' : 'https://schema.org/EventScheduled',
    'eventAttendanceMode': 'https://schema.org/OfflineEventAttendanceMode',
    'location': { '@type': 'Place', 'name': f.venue.name },
    'image': p.poster ? [absolute(p.poster.url)] : undefined,
    'url': absolute(`/${prefix}/${p.slug}`),
    ...(f.booking?.link ? { offers: { '@type': 'Offer', 'url': absolute(f.booking.link), 'availability': f.booking.state === 'sold-out' ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock' } } : {}),
  }))
  // "<" is escaped so a title can never close the script element.
  return {
    link: [{ key: 'canonical', rel: 'canonical', href: absolute(`/${prefix}/${p.slug}`) }],
    script: [{ key: 'public-site-events', type: 'application/ld+json', innerHTML: JSON.stringify(events).replace(/</g, '\\u003c') }],
  }
})
</script>

<template>
  <div v-if="production">
    <PublicSiteProductionTop :production="production" />

    <UContainer>
      <UPage>
        <div :class="['grid gap-8 py-8', hasPanel ? 'lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]' : '']">
          <div class="min-w-0 space-y-6 lg:col-start-1">
            <PublicSiteProductionNotes :production="production" />
          </div>

          <aside
            v-if="hasPanel"
            id="dates"
            class="min-w-0 scroll-mt-24 lg:col-start-2 lg:row-span-2 lg:row-start-1"
          >
            <div class="space-y-6 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:rounded-lg lg:border lg:border-default lg:p-4">
              <PublicSiteProductionDates
                :production="production"
                :prefix="prefix"
              />
              <PublicSiteProductionVenues
                v-if="production.venues?.length"
                :venues="production.venues"
              />
            </div>
          </aside>

          <div class="min-w-0 space-y-6 lg:col-start-1">
            <section
              v-if="production.description?.trim()"
              aria-labelledby="about-heading"
              class="space-y-3"
            >
              <h2
                id="about-heading"
                class="text-lg font-semibold text-highlighted"
              >
                {{ t('public-site.production.about', { production: word('production') }) }}
              </h2>
              <MarkdownText :text="production.description" />
            </section>

            <PublicSiteProductionCredits :production="production" />

            <PublicSiteAddedSections
              :sections="production.sections ?? []"
              :subject="{ productionId: production.id }"
            />

            <section
              v-if="production.appearances?.length"
              aria-labelledby="appearances-heading"
              class="space-y-2"
            >
              <h2
                id="appearances-heading"
                class="text-lg font-semibold text-highlighted"
              >
                {{ t('public-site.production.also-appearing') }}
              </h2>
              <ul class="space-y-1">
                <li
                  v-for="a in production.appearances"
                  :key="`${a.slug}-${a.startsAt}`"
                >
                  <ULink
                    :to="`/${prefix}/${a.slug}`"
                    class="font-medium"
                  >{{ a.title }}</ULink><span class="text-muted">, {{ dateTime(a.startsAt) }}</span>
                </li>
              </ul>
            </section>

            <section
              v-if="production.photos.length"
              aria-labelledby="photos-heading"
            >
              <h2
                id="photos-heading"
                class="mb-2 text-lg font-semibold text-highlighted"
              >
                {{ t('public-site.production.photos') }}
              </h2>
              <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <li
                  v-for="photo in production.photos"
                  :key="photo.url"
                >
                  <img
                    :src="photo.url"
                    :alt="photo.alt"
                    :width="photo.width ?? undefined"
                    :height="photo.height ?? undefined"
                    loading="lazy"
                    class="aspect-[3/2] w-full rounded-md object-cover"
                  >
                </li>
              </ul>
            </section>

            <PublicSiteBillingLines
              :lines="production.lines ?? []"
              placement="footer"
            />
          </div>
        </div>
      </UPage>
    </UContainer>
  </div>
</template>
