<!-- What's on (C-38): published, listed productions with a scheduled performance still to come,
     soonest first, filtered by category, season, collection, venue and month from one toolbar over the list
     (a sheet on a phone). Unfiltered, the soonest show is billed
     at the top with its next dates (PublicSiteSpotlight); the rest follow under the month they next
     play, each month as wide as its shows so that small months share a row. Each card links to the
     production's page. The filters are a GET form, so the page works with scripts off. -->
<script setup lang="ts">
interface Listing {
  id: string
  slug: string
  title: string
  subtitle: string | null
  summary: string | null
  category: { label: string } | null
  age: string | null
  hasEffects: boolean
  hasWarnings: boolean
  nextStartsAt: number
  lastStartsAt: number
  lastEndsAt: number
  venues: string[]
  poster: { url: string, alt: string, width: number | null, height: number | null } | null
  price: PriceSummaryView | null
}
interface Filters {
  categories: { slug: string, label: string }[]
  seasons: { slug: string, name: string }[]
  collections?: { slug: string, name: string }[]
  venues: { slug: string, name: string }[]
  months: string[]
}
type Key = 'category' | 'season' | 'collection' | 'venue' | 'month'

const { t } = useT()
const { span, monthYear, toLocal } = useDates()
const route = useRoute()
const chosen = computed(() => Object.fromEntries((['category', 'season', 'collection', 'venue', 'month'] as Key[])
  .map(k => [k, typeof route.query[k] === 'string' ? route.query[k] : undefined])
  .filter(([, v]) => v)) as Partial<Record<Key, string>>)
const [{ data }, { data: filters }] = await Promise.all([
  useAPI<{ productions: Listing[] }>('/api/public-site/productions', { key: 'public-site:whats-on', query: chosen, watch: [chosen] }),
  useAPI<Filters>('/api/public-site/whats-on-filters', { key: 'public-site:whats-on-filters' }),
])
if (!data.value) throw createError({ statusCode: 404, statusMessage: t('public-site.whats-on.not-found'), fatal: true })
useSeoMeta({ title: () => t('public-site.whats-on.title'), description: () => t('public-site.whats-on.description') })
// A filtered list is the same list narrowed: search engines are pointed at the whole of it.
const canonical = new URL('/whats-on', useRequestURL().origin).toString()
useHead({ link: [{ key: 'canonical', rel: 'canonical', href: canonical }] })
const productions = computed(() => data.value?.productions ?? [])
const filtered = computed(() => Object.keys(chosen.value).length > 0)
// The soonest show takes the spotlight while nothing is filtered; every other show sits under its month.
const spotlight = computed(() => (filtered.value ? null : productions.value[0] ?? null))
const months = computed(() => {
  const groups = new Map<string, Listing[]>()
  for (const p of productions.value) {
    if (p === spotlight.value) continue
    const month = toLocal(p.nextStartsAt).slice(0, 7) // not-policy: the year and month of a local date
    groups.set(month, [...(groups.get(month) ?? []), p])
  }
  return [...groups.entries()].map(([month, shows]) => ({ month, label: monthYear(`${month}-01`), shows }))
})
// A month is as wide as its shows, up to the full row, so small months share a row when whole ones fit.
const widths = [['sm:col-span-1', 'sm:col-span-2'], ['lg:col-span-1', 'lg:col-span-2', 'lg:col-span-3'], ['xl:col-span-1', 'xl:col-span-2', 'xl:col-span-3', 'xl:col-span-4']]
const across = (shows: number) => widths.map(w => w[Math.min(shows, w.length) - 1])

// A group shows only when it offers a real choice. Each choice keeps the other filters as they are.
const link = (key: Key, value: string | undefined) => ({ path: '/whats-on', query: { ...chosen.value, [key]: value } })
const groups = computed(() => {
  const f = filters.value
  if (!f) return []
  const all: { key: Key, label: string, options: { value: string, label: string }[] }[] = [
    { key: 'category', label: t('public-site.whats-on.filter-category'), options: f.categories.map(c => ({ value: c.slug, label: c.label })) },
    { key: 'season', label: t('public-site.whats-on.filter-season'), options: f.seasons.map(s => ({ value: s.slug, label: s.name })) },
    { key: 'collection', label: t('public-site.whats-on.filter-collection'), options: (f.collections ?? []).map(c => ({ value: c.slug, label: c.name })) },
    { key: 'venue', label: t('public-site.whats-on.filter-venue'), options: f.venues.map(v => ({ value: v.slug, label: v.name })) },
    { key: 'month', label: t('public-site.whats-on.filter-month'), options: f.months.map(m => ({ value: m, label: monthYear(`${m}-01`) })) },
  ]
  return all.filter(g => g.options.length > 1 || chosen.value[g.key])
})
const chips = computed(() => groups.value.flatMap((g) => {
  const value = chosen.value[g.key]
  const option = value ? g.options.find(o => o.value === value) : undefined
  return value ? [{ key: g.key, label: option?.label ?? value }] : []
}))
const listed = computed(() => months.value.reduce((n, m) => n + m.shows.length, 0))

// A choice applies at once. With scripts off the noscript style swaps in a plain GET form instead (C-38).
const pick = (key: Key, value: string) => navigateTo(link(key, value || undefined), { replace: true })
const sheet = ref(false)
useHead({ noscript: [{ key: 'whats-on-filters', innerHTML: '<style>.whats-on-nojs{display:flex!important}.whats-on-filters,.whats-on-filter-open{display:none!important}</style>' }] })
</script>

<template>
  <PageFrame
    :title="t('public-site.whats-on.title')"
    width="full"
  >
    <PublicSiteSpotlight
      v-if="spotlight"
      :show="spotlight"
      class="mb-8"
    />
    <div
      v-if="groups.length || productions.length"
      class="mb-8 flex flex-col gap-3 border-b border-default pb-4"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="coming-up"
          class="text-2xl font-bold text-highlighted sm:text-3xl"
        >
          {{ t('public-site.whats-on.coming-up') }}
          <span class="ms-2 text-sm font-normal text-muted">{{ t('public-site.whats-on.month-count', { count: listed }) }}</span>
        </h2>
        <div
          v-if="groups.length"
          role="group"
          :aria-label="t('public-site.whats-on.filters')"
          class="whats-on-filters hidden flex-wrap items-center gap-2 sm:flex"
        >
          <PublicSiteWhatsOnFilter
            v-for="g in groups"
            :key="g.key"
            :name="g.key"
            :label="g.label"
            :any="t('public-site.whats-on.filter-any')"
            :options="g.options"
            :value="chosen[g.key]"
            @pick="pick(g.key, $event)"
          />
        </div>
        <PublicSiteFilterForm
          v-if="groups.length"
          action="/whats-on"
          :label="t('public-site.whats-on.filters')"
          class="whats-on-nojs hidden flex-wrap items-center gap-3"
        >
          <PublicSiteWhatsOnFilter
            v-for="g in groups"
            :key="g.key"
            :name="g.key"
            :label="g.label"
            :any="t('public-site.whats-on.filter-any')"
            :options="g.options"
            :value="chosen[g.key]"
            native
          />
          <UButton
            type="submit"
            :label="t('public-site.whats-on.apply')"
            color="neutral"
            variant="outline"
            size="sm"
          />
        </PublicSiteFilterForm>
        <UButton
          v-if="groups.length"
          :label="t('public-site.whats-on.filter')"
          icon="i-lucide-sliders-horizontal"
          color="neutral"
          variant="outline"
          class="whats-on-filter-open sm:hidden"
          @click="sheet = true"
        >
          <template
            v-if="chips.length"
            #trailing
          >
            <UBadge
              :label="String(chips.length)"
              color="neutral"
              size="sm"
            />
          </template>
        </UButton>
      </div>
      <ul
        v-if="chips.length"
        class="flex flex-wrap items-center gap-2"
      >
        <li
          v-for="c in chips"
          :key="c.key"
        >
          <UButton
            :to="link(c.key, undefined)"
            :label="c.label"
            :aria-label="t('public-site.whats-on.remove-filter', { label: c.label })"
            trailing-icon="i-lucide-x"
            color="neutral"
            variant="soft"
            size="sm"
            class="rounded-full"
          />
        </li>
        <li>
          <UButton
            to="/whats-on"
            :label="t('public-site.whats-on.clear-all')"
            variant="link"
            size="sm"
          />
        </li>
      </ul>
    </div>
    <USlideover
      v-model:open="sheet"
      side="bottom"
      :title="t('public-site.whats-on.filters')"
    >
      <template #body>
        <div class="flex flex-col gap-4">
          <PublicSiteWhatsOnFilter
            v-for="g in groups"
            :key="g.key"
            :name="g.key"
            :label="g.label"
            :any="t('public-site.whats-on.filter-any')"
            :options="g.options"
            :value="chosen[g.key]"
            stacked
            @pick="pick(g.key, $event)"
          />
        </div>
      </template>
      <template #footer>
        <div class="flex w-full items-center justify-between gap-3">
          <UButton
            v-if="chips.length"
            to="/whats-on"
            :label="t('public-site.whats-on.clear-all')"
            variant="link"
            @click="sheet = false"
          />
          <UButton
            :label="t('public-site.whats-on.show-results', { count: listed })"
            class="ms-auto"
            @click="sheet = false"
          />
        </div>
      </template>
    </USlideover>
    <div
      v-if="productions.length"
      class="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
    >
      <section
        v-for="m in months"
        :key="m.month"
        :aria-labelledby="`month-${m.month}`"
        class="grid grid-cols-subgrid content-start"
        :class="across(m.shows.length)"
      >
        <div class="col-span-full mb-4 flex items-baseline gap-3 border-b border-default pb-2">
          <h3
            :id="`month-${m.month}`"
            class="text-2xl font-bold text-highlighted"
          >
            {{ m.label }}
          </h3>
          <span class="text-sm text-muted">{{ t('public-site.whats-on.month-count', { count: m.shows.length }) }}</span>
        </div>
        <ul class="col-span-full grid grid-cols-subgrid gap-y-6">
          <li
            v-for="p in m.shows"
            :key="p.id"
          >
            <PublicSiteShowCard
              :to="`/whats-on/${p.slug}`"
              :title="p.title"
              :description="markdownText(p.summary) || p.subtitle"
              :poster="p.poster"
              :price="p.price"
              :when="span(p.nextStartsAt, p.lastStartsAt)"
              :age="p.age"
              :effects="p.hasEffects"
              :warnings="p.hasWarnings"
              :details="[p.venues.join(', '), p.category?.label].filter(Boolean).join(' · ')"
            />
          </li>
        </ul>
      </section>
    </div>
    <EmptyState
      v-else
      icon="i-lucide-calendar"
      :title="filtered ? t('public-site.whats-on.none-match') : t('public-site.whats-on.empty')"
      :description="filtered ? t('public-site.whats-on.none-match-description') : t('public-site.whats-on.empty-description')"
      :action="filtered ? { label: t('public-site.whats-on.clear-filters'), to: '/whats-on' } : undefined"
    />
  </PageFrame>
</template>
