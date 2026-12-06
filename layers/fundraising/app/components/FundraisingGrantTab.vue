<!-- A Grants tab's body: the applications the path answers, each opening its own page, with what was
     asked, awarded and received; the empty state is the caller's. -->
<script setup lang="ts">
import type { GrantLine } from '../composables/useGrantText'

const props = defineProps<{ path: string, empty: { title: string, description: string } }>()
const { t } = useT()
const { money } = useMoneyText()
const text = useGrantText()
const { data, status, error, refresh } = await useAPI<{ grants: GrantLine[] }>(() => props.path, { key: `fundraising:grants:${props.path}` })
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
      icon="i-lucide-scroll-text"
      :title="empty.title"
      :description="empty.description"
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
        icon="i-lucide-scroll-text"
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
