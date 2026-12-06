<!-- A season's public page (part 6): its dates and summary, then its productions in the order they
     open, each linking to the address it has now: /whats-on while current, /shows once past. -->
<script setup lang="ts">
interface Production {
  id: string
  slug: string
  title: string
  subtitle: string | null
  summary: string | null
  category: { label: string } | null
  firstStartsAt: number | null
  lastStartsAt: number | null
  lastEndsAt: number | null
  cancelled: boolean
  past: boolean
  poster: { url: string, alt: string, width: number | null, height: number | null } | null
  age: string | null
  hasEffects: boolean
  hasWarnings: boolean
}
interface Season {
  id: string
  slug: string
  name: string
  startsOn: string
  endsOn: string
  summary: string | null
  archived: boolean
  productions: Production[]
  /** The season's own words (C-67). */
  wording?: Record<string, string> | null
}

const { t } = useT()
const { span } = useDates()
const route = useRoute()
const slug = computed(() => String(route.params.slug))
const { data } = await useAPI<Season>(() => `/api/public-site/seasons/${encodeURIComponent(slug.value)}`, { key: `public-site:season:${slug.value}` })
if (!data.value) throw createError({ statusCode: 404, statusMessage: t('public-site.season.not-found'), fatal: true })
const season = computed(() => data.value!)
const { Word } = usePublicWords(() => season.value.wording)

// The origin is read here, during setup: inside the head callback the request is no longer to hand.
const origin = useRequestURL().origin
useSeoMeta({
  title: () => season.value.name,
  description: () => markdownText(season.value.summary) || undefined,
  ogTitle: () => season.value.name,
  ogDescription: () => markdownText(season.value.summary) || undefined,
  ogType: 'website',
  ogUrl: () => new URL(`/seasons/${season.value.slug}`, origin).toString(),
})
useHead(() => ({
  link: [{ key: 'canonical', rel: 'canonical', href: new URL(`/seasons/${season.value.slug}`, origin).toString() }],
}))
</script>

<template>
  <PageFrame
    v-if="data"
    :title="season.name"
    :description="t('public-site.season.kind', { dates: span(season.startsOn, season.endsOn) })"
    width="full"
  >
    <MarkdownText
      v-if="season.summary"
      :text="season.summary"
      class="mb-6 max-w-3xl"
    />
    <ul
      v-if="season.productions.length"
      class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
    >
      <li
        v-for="p in season.productions"
        :key="p.id"
      >
        <PublicSiteShowCard
          :to="`/${p.past ? 'shows' : 'whats-on'}/${p.slug}`"
          :title="p.title"
          :description="markdownText(p.summary) || p.subtitle"
          :poster="p.poster"
          :when="p.firstStartsAt && p.lastStartsAt ? span(p.firstStartsAt, p.lastStartsAt) : t('public-site.season.dates-soon')"
          :details="p.category?.label"
          :cancelled="p.cancelled"
          :age="p.age"
          :effects="p.hasEffects"
          :warnings="p.hasWarnings"
        />
      </li>
    </ul>
    <EmptyState
      v-else
      icon="i-lucide-calendar"
      :title="t('public-site.season.empty')"
      :description="t('public-site.season.empty-description', { Productions: Word('productions') })"
    />
  </PageFrame>
</template>
