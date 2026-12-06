<!-- The claims against a funding award (BC-39, BC-40): number and title, what it asks or was approved
     for, and its state. Each opens where the reader may open it; one they may not open is not a link. -->
<script setup lang="ts">
import type { ClaimState } from '../composables/useBudgetText'

export interface AwardClaim { id: string, number: string | null, title: string, state: ClaimState, totalMinor: number, approvedMinor: number | null, paidMinor: number }

defineProps<{ claims: AwardClaim[], currency: string, linkOf: (claim: AwardClaim) => string | null, /** Fills a PageSection. */ flush?: boolean }>()
const { t } = useT()
const text = useBudgetText()
</script>

<template>
  <RecordList
    :label="t('budgets.screens.awards.claims')"
    :flush="flush"
  >
    <RecordListItem
      v-for="claim in claims"
      :key="claim.id"
      icon="i-lucide-receipt"
      :name="claim.number ? t('budgets.screens.claims.numbered', { number: claim.number, title: claim.title }) : `${t('budgets.screens.awards.unnumbered')}: ${claim.title}`"
      :description="text.money(claim.approvedMinor ?? claim.totalMinor, currency)"
      :to="linkOf(claim) ?? undefined"
    >
      <StatusBadge v-bind="text.claimState(claim.state)" />
    </RecordListItem>
  </RecordList>
</template>
