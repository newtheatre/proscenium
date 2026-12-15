<!-- One of the person's own claims on Expenses: its number and what it is for, the amount (what was
     approved once decided) and where it has got to. Opens the claim. -->
<script setup lang="ts">
import type { ClaimState } from '../composables/useBudgetText'

export interface MyClaim { id: string, number: string | null, title: string, state: ClaimState, currency: string, totalMinor: number, approvedMinor: number | null, createdAt: number }

const props = defineProps<{ claim: MyClaim, muted?: boolean }>()
const { t } = useT()
const { day } = useDates()
const text = useBudgetText()
const name = computed(() => props.claim.number ? t('budgets.screens.claims.numbered', { number: props.claim.number, title: props.claim.title }) : props.claim.title)
const description = computed(() => [text.money(props.claim.approvedMinor ?? props.claim.totalMinor, props.claim.currency), t('budgets.screens.claims.started', { day: day(props.claim.createdAt) })].join(' · '))
</script>

<template>
  <RecordListItem
    icon="i-lucide-receipt"
    :name="name"
    :description="description"
    :to="`/members/expenses/claims/${claim.id}`"
    :muted="muted"
  >
    <template #below>
      <StatusBadge v-bind="text.claimState(claim.state)" />
    </template>
  </RecordListItem>
</template>
