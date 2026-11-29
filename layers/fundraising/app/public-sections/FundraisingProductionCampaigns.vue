<!-- FR-13: a production's page shows the campaigns open now that are tied to it. -->
<script setup lang="ts">
import type { OpenCampaign } from '../components/FundraisingCampaignCards.vue'

const props = defineProps<{ id: string }>()
const { t } = useT()
const { data } = await useAPI<{ campaigns: OpenCampaign[] }>(() => `/api/fundraising/productions/${props.id}/open-campaigns`, { key: `fundraising:production-campaigns:${props.id}` })
</script>

<template>
  <section
    v-if="data?.campaigns.length"
    aria-labelledby="campaigns-heading"
    class="space-y-3"
  >
    <h2
      id="campaigns-heading"
      class="text-lg font-semibold text-highlighted"
    >
      {{ t('fundraising.campaigns.production-heading') }}
    </h2>
    <FundraisingCampaignCards :campaigns="data.campaigns" />
  </section>
</template>
