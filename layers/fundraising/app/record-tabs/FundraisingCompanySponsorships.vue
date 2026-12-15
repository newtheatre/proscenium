<!-- T2: the Sponsorships tab on a company (FR-33), each opening its own page with its term and state. -->
<script setup lang="ts">
import type { SponsorshipLine } from '../composables/useSponsorshipText'

const props = defineProps<{ recordId: string }>()
const { t } = useT()
const text = useSponsorshipText()
const { data, status, error, refresh } = await useAPI<{ sponsorships: SponsorshipLine[] }>(() => `/api/fundraising/companies/${props.recordId}/sponsorships`, { key: `fundraising:company-sponsorships:${props.recordId}` })
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <EmptyState
      v-if="!data?.sponsorships.length"
      icon="i-lucide-handshake"
      :title="t('fundraising.company-sponsorships.none')"
      :description="t('fundraising.company-sponsorships.none-help')"
    />
    <RecordList
      v-else
      :label="t('fundraising.navigation.sponsorships.label')"
      flush
    >
      <RecordListItem
        v-for="s in data.sponsorships"
        :key="s.id"
        :to="`/console/fundraising/sponsorships/${s.id}`"
        icon="i-lucide-handshake"
        :name="text.term(s)"
        :description="`${text.gives(s)} · ${text.covers(s)}`"
      >
        <StatusBadge
          :tone="text.state(s).tone"
          :label="text.state(s).label"
        />
      </RecordListItem>
    </RecordList>
  </DataBoundary>
</template>
