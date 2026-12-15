<!-- A campaign (P2, FR-11): its story, progress where it shows it, the Give page's amounts while it is
     open, and the names of donors who chose to be named, with a band or amount only where they allowed
     it (K3). A closed campaign says so and points to its fund instead. -->
<script setup lang="ts">
import type { GiveOptions } from '../../composables/useGive'

interface Named { name: string, amountMinor: number | null, band: { fromMinor: number, toMinor: number | null } | null }
interface PublicCampaign {
  slug: string
  title: string
  summary: string
  body: string | null
  state: 'open' | 'closed'
  currency: string
  fund: { id: string, name: string }
  progress: { raisedMinor: number, targetMinor: number | null, currency: string } | null
  names: Named[] | null
  image: { url: string, alt: string | null } | null
}

const { t } = useT()
const { money } = useMoneyText()
const route = useRoute()
const slug = computed(() => String(route.params.slug))
const [{ data, status, error, refresh }, { data: amounts }] = await Promise.all([
  useAPI<{ campaign: PublicCampaign }>(() => `/api/fundraising/support/${slug.value}`, { key: `fundraising:support:${slug.value}` }),
  useAPI<Pick<GiveOptions, 'presets' | 'currency'>>('/api/fundraising/give/options', { key: 'fundraising:give:amounts' }),
])
const c = computed(() => data.value?.campaign)
useSeoMeta({ title: () => c.value?.title ?? t('fundraising.support.title'), description: () => c.value?.summary })
const beside = (n: Named, currency: string) => n.amountMinor !== null
  ? money(n.amountMinor, currency)
  : n.band
    ? (n.band.toMinor === null ? t('fundraising.support.band-top', { from: money(n.band.fromMinor, currency) }) : t('fundraising.support.band', { from: money(n.band.fromMinor, currency), to: money(n.band.toMinor, currency) }))
    : null
</script>

<template>
  <PageFrame
    :title="c?.title ?? t('fundraising.support.title')"
    :description="c?.summary"
    width="reading"
  >
    <template
      v-if="c?.state === 'open'"
      #primary
    >
      <UButton
        :to="`/support/give?campaign=${c.slug}`"
        icon="i-lucide-hand-heart"
        :label="t('fundraising.support.give')"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="c"
        class="space-y-8"
      >
        <UAlert
          v-if="c.state === 'closed'"
          color="info"
          variant="subtle"
          icon="i-lucide-circle-check"
          :title="t('fundraising.support.closed')"
          :actions="[{ label: t('fundraising.support.give-to', { fund: c.fund.name }), to: `/support/give?fund=${c.fund.id}` }]"
        />
        <img
          v-if="c.image"
          :src="c.image.url"
          :alt="c.image.alt ?? ''"
          class="aspect-video w-full rounded-lg object-cover"
        >
        <FundraisingProgress
          v-if="c.progress"
          :progress="c.progress"
        />
        <MarkdownText
          v-if="c.body"
          :text="c.body"
        />
        <div
          v-if="c.state === 'open' && amounts?.presets.length"
          class="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2"
        >
          <UButton
            v-for="p in amounts.presets"
            :key="p"
            :to="`/support/give?campaign=${c.slug}&amount=${p}`"
            :label="money(p, amounts.currency)"
            :aria-label="t('fundraising.support.give-amount', { amount: money(p, amounts.currency) })"
            size="lg"
            variant="outline"
            color="neutral"
            block
          />
        </div>
        <UButton
          v-if="c.state === 'open'"
          :to="`/support/give?campaign=${c.slug}`"
          icon="i-lucide-hand-heart"
          size="lg"
          variant="subtle"
          block
          :label="t('fundraising.support.give-to-campaign', { campaign: c.title })"
        />
        <PageSection
          v-if="c.names?.length"
          :title="t('fundraising.support.thanks-to')"
        >
          <ul class="divide-y divide-default">
            <li
              v-for="(n, i) in c.names"
              :key="i"
              class="flex justify-between gap-4 py-2"
            >
              <span>{{ n.name }}</span>
              <span
                v-if="beside(n, c.currency)"
                class="text-end text-muted tabular-nums"
              >{{ beside(n, c.currency) }}</span>
            </li>
          </ul>
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
