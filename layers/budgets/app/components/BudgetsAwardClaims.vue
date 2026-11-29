<!-- The claims against a funding award (BC-39, BC-40): number, what it asks or was approved for, and
     its state. Each links where the reader may open it; a claim they may not open is shown unlinked. -->
<script setup lang="ts">
import type { ClaimState } from '../composables/useBudgetText'

export interface AwardClaim { id: string, number: string | null, title: string, state: ClaimState, totalMinor: number, approvedMinor: number | null, paidMinor: number }

defineProps<{ claims: AwardClaim[], currency: string, linkOf: (claim: AwardClaim) => string | null }>()
const { t } = useT()
const text = useBudgetText()
</script>

<template>
  <ul class="divide-y divide-default">
    <li
      v-for="claim in claims"
      :key="claim.id"
      class="flex items-center justify-between gap-4 py-2"
    >
      <ULink
        v-if="linkOf(claim)"
        :to="linkOf(claim)!"
      >
        {{ claim.number ?? t('budgets.screens.awards.unnumbered') }}
      </ULink>
      <span v-else>{{ claim.number ?? t('budgets.screens.awards.unnumbered') }}</span>
      <span class="flex items-center gap-3">
        <span class="tabular-nums">{{ text.money(claim.approvedMinor ?? claim.totalMinor, currency) }}</span>
        <StatusBadge v-bind="text.claimState(claim.state)" />
      </span>
    </li>
  </ul>
</template>
