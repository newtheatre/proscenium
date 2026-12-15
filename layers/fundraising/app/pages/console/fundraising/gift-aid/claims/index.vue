<!-- Gift Aid claims (C7): newest first with their state and figures; what waits for a claim, and why
     other gifts cannot be claimed. One claim is prepared at a time. -->
<script setup lang="ts">
import type { ClaimSummary } from '../../../../../composables/useClaimText'

interface Claims { claims: ClaimSummary[], eligible: { count: number, totalMinor: number }, ineligible: { reason: string, count: number }[], canPrepare: boolean }

const { t } = useT()
const { money } = useMoneyText()
const { title, badge, line } = useClaimText()
const { data, status, error, refresh } = await useAPI<Claims>('/api/fundraising/claims', { key: 'fundraising:claims' })
const starting = ref(false)
const open = computed(() => data.value?.claims.find(c => c.state === 'draft' || c.state === 'ready'))
const currency = computed(() => data.value?.claims[0]?.currency ?? 'GBP')
</script>

<template>
  <PageFrame :title="t('fundraising.navigation.claims.label')">
    <template
      v-if="data?.canPrepare"
      #primary
    >
      <UButton
        v-if="open"
        icon="i-lucide-arrow-right"
        :label="t('fundraising.claim.continue', { number: open.number })"
        :to="`/console/fundraising/gift-aid/claims/${open.id}`"
      />
      <UButton
        v-else
        icon="i-lucide-plus"
        :label="t('fundraising.claim.new')"
        @click="starting = true"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="data"
        class="space-y-6"
      >
        <FactStrip
          framed
          :facts="[
            { label: t('fundraising.claim.waiting'), value: String(data.eligible.count) },
            { label: t('fundraising.claim.waiting-total'), value: money(data.eligible.totalMinor, currency), strong: true },
            ...data.ineligible.map(i => ({ label: t(`fundraising.gift-aid.reason.${i.reason}`), value: String(i.count), strong: false })),
          ]"
        />
        <EmptyState
          v-if="!data.claims.length"
          icon="i-lucide-landmark"
          :title="t('fundraising.claim.empty')"
          :description="t('fundraising.claim.empty-help')"
        />
        <RecordList
          v-else
          :label="t('fundraising.navigation.claims.label')"
        >
          <RecordListItem
            v-for="c in data.claims"
            :key="c.id"
            :to="`/console/fundraising/gift-aid/claims/${c.id}`"
            icon="i-lucide-landmark"
            :name="title(c)"
            :description="line(c)"
          >
            <StatusBadge v-bind="badge(c)" />
          </RecordListItem>
        </RecordList>
      </div>
    </DataBoundary>
    <FundraisingClaimStartDialog
      v-if="data?.canPrepare"
      v-model:open="starting"
      @started="id => navigateTo(`/console/fundraising/gift-aid/claims/${id}`)"
    />
  </PageFrame>
</template>
