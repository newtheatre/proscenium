<!-- S2's Results tab (COM-17): handed over, what core says happened to each email, and who was left
     out and why. Live until the final counts are copied, which then outlast core's log. -->
<script setup lang="ts">
import type { CampaignResults } from '../../shared/views'

const props = defineProps<{ campaignId: string }>()
const { t } = useT()
const { data, status, error, refresh } = await useAPI<CampaignResults & { final: boolean }>(() => `/api/communications/campaigns/${props.campaignId}/results`, { key: `communications:results:${props.campaignId}` })
const n = (state: string) => data.value?.deliveries[state] ?? 0
const facts = computed(() => data.value
  ? [
      { label: t('communications.results.handed'), value: String(data.value.handed) },
      { label: t('communications.results.sent'), value: String(n('sent')) },
      { label: t('communications.results.waiting'), value: String(n('queued') + n('sending') + n('retrying') + n('held')) },
      { label: t('communications.results.bounced'), value: String(n('bounced') + n('complained')) },
      { label: t('communications.results.failed'), value: String(n('failed')) },
      { label: t('communications.results.not-sent'), value: String(n('skipped') + n('suppressed')) },
    ]
  : [])
const excluded = computed(() => Object.entries(data.value?.excluded ?? {}).map(([reason, count]) => ({ reason, count })))
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <div
      v-if="data"
      class="space-y-4"
    >
      <FactStrip :facts="facts" />
      <p class="text-sm text-muted">
        {{ t(data.final ? 'communications.results.final' : 'communications.results.live') }}
      </p>
      <PageSection
        v-if="excluded.length"
        :title="t('communications.results.excluded')"
      >
        <ul class="space-y-1 text-sm">
          <li
            v-for="e in excluded"
            :key="e.reason"
          >
            {{ t(`communications.results.reason.${e.reason}`, { count: e.count }) }}
          </li>
        </ul>
      </PageSection>
    </div>
  </DataBoundary>
</template>
