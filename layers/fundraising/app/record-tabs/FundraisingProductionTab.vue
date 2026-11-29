<!-- The Fundraising tab on a production (T3): its campaigns, each opening its own page, and a way to
     start one for the show. -->
<script setup lang="ts">
import type { CampaignLine } from '../composables/useCampaignText'

const props = defineProps<{ recordId: string }>()
const { t } = useT()
const text = useCampaignText()
const { data, status, error, refresh } = await useAPI<{ campaigns: CampaignLine[] }>(() => `/api/fundraising/productions/${props.recordId}/campaigns`, { key: `fundraising:production:${props.recordId}` })
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <EmptyState
      v-if="!data?.campaigns.length"
      icon="i-lucide-megaphone"
      :title="t('fundraising.production-tab.none')"
      :description="t('fundraising.production-tab.none-help')"
    />
    <RecordList
      v-else
      :label="t('fundraising.navigation.campaigns.label')"
      flush
    >
      <RecordListItem
        v-for="c in data.campaigns"
        :key="c.id"
        :to="`/console/fundraising/campaigns/${c.id}`"
        icon="i-lucide-megaphone"
        :name="c.title"
        :description="`${text.raised(c)} · ${text.dates(c)}`"
      >
        <StatusBadge
          :tone="text.state(c).tone"
          :label="text.state(c).label"
        />
      </RecordListItem>
    </RecordList>
  </DataBoundary>
</template>
