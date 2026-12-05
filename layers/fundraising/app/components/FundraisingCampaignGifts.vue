<!-- A campaign's gifts, newest first (C6's gifts tab), the first hundred with a link to the rest on
     Donations. Reading them is audited, as on Donations. -->
<script setup lang="ts">
import type { DonationLine } from '../composables/useDonationText'

const props = defineProps<{ campaignId: string }>()
const { t } = useT()
const SHOWN = 100 // not-policy: the kit's largest page
const { data, status, error, refresh } = await useAPI<{ rows: DonationLine[], total: number }>('/api/fundraising/donations', { key: `fundraising:campaign-gifts:${props.campaignId}`, query: { campaign: props.campaignId, size: SHOWN } })
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <EmptyState
      v-if="!data?.rows.length"
      icon="i-lucide-hand-heart"
      :title="t('fundraising.campaign.no-gifts')"
    />
    <template v-else>
      <FundraisingDonationList
        :donations="data.rows"
        :label="t('fundraising.campaign.gifts')"
      />
      <ULink
        v-if="data.total > data.rows.length"
        :to="`/console/fundraising/donations?campaign=${props.campaignId}`"
        class="mt-3 inline-block text-sm"
      >
        {{ t('fundraising.campaign.all-gifts', { count: data.total }) }}
      </ULink>
    </template>
  </DataBoundary>
</template>
