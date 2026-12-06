<!-- Support us (P1, FR-09, FR-33): the campaigns open now, with their progress where they show it,
     the funds a donor may give to, each with a way to give, and the sponsors thanked (S4). -->
<script setup lang="ts">
import type { PublicSponsor } from '../../composables/useSponsorshipText'
import type { OpenCampaign } from '../../components/FundraisingCampaignCards.vue'

const { t } = useT()
useSeoMeta({ title: () => t('fundraising.support.title') })
const { data, status, error, refresh } = await useAPI<{
  campaigns: OpenCampaign[]
  funds: { id: string, name: string, purpose: string | null, isDefault: boolean }[]
  sponsors: PublicSponsor[]
}>('/api/fundraising/support', { key: 'fundraising:support' })
</script>

<template>
  <PageFrame
    :title="t('fundraising.support.title')"
    :description="t('fundraising.support.help')"
    width="reading"
  >
    <template #primary>
      <UButton
        to="/support/give"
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
      <div class="space-y-8">
        <PageSection
          v-if="data?.campaigns.length"
          :title="t('fundraising.support.campaigns')"
        >
          <FundraisingCampaignCards :campaigns="data.campaigns" />
        </PageSection>
        <PageSection :title="t('fundraising.support.funds')">
          <RecordList
            :label="t('fundraising.support.funds')"
            flush
          >
            <RecordListItem
              v-for="f in data?.funds ?? []"
              :key="f.id"
              :to="`/support/give?fund=${f.id}`"
              icon="i-lucide-piggy-bank"
              :name="f.name"
              :description="f.purpose ?? undefined"
            />
          </RecordList>
        </PageSection>
        <PageSection
          v-if="data?.sponsors.length"
          :title="t('fundraising.sponsors.heading')"
          :description="t('fundraising.sponsors.help')"
        >
          <FundraisingSponsorList :sponsors="data.sponsors" />
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
