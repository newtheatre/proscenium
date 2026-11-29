<!-- The Grants tab on a production (FR-52): applications for the show, each opening its own page,
     with what was asked, awarded and received. -->
<script setup lang="ts">
import type { GrantLine } from '../composables/useGrantText'

const props = defineProps<{ recordId: string }>()
const { t } = useT()
const { money } = useMoneyText()
const text = useGrantText()
const { data, status, error, refresh } = await useAPI<{ grants: GrantLine[] }>(() => `/api/fundraising/productions/${props.recordId}/grants`, { key: `fundraising:production-grants:${props.recordId}` })
const describe = (g: GrantLine) => [text.describe(g), g.awardedMinor !== null ? t('fundraising.grant.received-amount', { amount: money(g.receivedMinor, g.currency) }) : null].filter(Boolean).join(' · ')
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <EmptyState
      v-if="!data?.grants.length"
      icon="i-lucide-landmark"
      :title="t('fundraising.production-grants.none')"
      :description="t('fundraising.production-grants.none-help')"
    />
    <RecordList
      v-else
      :label="t('fundraising.navigation.grants.label')"
      flush
    >
      <RecordListItem
        v-for="g in data.grants"
        :key="g.id"
        :to="`/console/fundraising/grants/${g.id}`"
        icon="i-lucide-landmark"
        :name="g.title"
        :description="describe(g)"
      >
        <StatusBadge
          :tone="text.state(g).tone"
          :label="text.state(g).label"
        />
      </RecordListItem>
    </RecordList>
  </DataBoundary>
</template>
