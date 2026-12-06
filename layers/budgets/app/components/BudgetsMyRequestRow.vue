<!-- One of the person's own requests to spend on Expenses: what it is for, the line, until when an
     approved one is set aside, and the decision's note. One nothing has been spent against can be
     withdrawn. -->
<script setup lang="ts">
export type RequestState = 'requested' | 'approved' | 'declined' | 'withdrawn' | 'fulfilled' | 'lapsed'
export interface MyRequest { id: string, lineName: string, budgetName: string, currency: string, amountMinor: number, description: string, neededBy: string | null, state: RequestState, decisionNote: string | null, fulfilledMinor: number, lapsesOn: string | null, createdAt: number }

const props = defineProps<{ request: MyRequest, muted?: boolean }>()
const emit = defineEmits<{ withdraw: [] }>()
const { t } = useT()
const { day } = useDates()
const text = useBudgetText()
const r = computed(() => props.request)
const description = computed(() => [
  text.money(r.value.amountMinor, r.value.currency),
  `${r.value.budgetName}: ${r.value.lineName}`,
  r.value.state === 'approved' && r.value.lapsesOn ? t('budgets.screens.requests.until', { day: day(r.value.lapsesOn) }) : null,
  r.value.decisionNote,
].filter(Boolean).join(' · '))
const withdrawable = computed(() => (r.value.state === 'requested' || r.value.state === 'approved') && !r.value.fulfilledMinor)
</script>

<template>
  <RecordListItem
    icon="i-lucide-hand-coins"
    :name="request.description"
    :description="description"
    :muted="muted"
  >
    <template #below>
      <StatusBadge v-bind="text.requestState(request.state)" />
    </template>
    <RowActions
      v-if="withdrawable"
      :items="[{ label: t('budgets.screens.requests.withdraw'), icon: 'i-lucide-x', onSelect: () => emit('withdraw') }]"
      :label="t('budgets.screens.requests.actions', { request: request.description })"
    />
  </RecordListItem>
</template>
