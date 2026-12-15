<!-- A request to spend on its own page (BC-16): what it is for and the line it comes out of, with that
     line's figures for whoever may decide it (ruling 12), so they need not leave Approvals for the budget. Approve is the
     primary and Decline is in the menu; deciding goes back to Approvals, as a claim's review does. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { RequestState } from '../../../../composables/useBudgetText'

interface Figures { budgetedMinor: number, committedMinor: number, pendingMinor: number, actualMinor: number, remainingMinor: number, over: boolean }
interface RequestView {
  request: { id: string, lineName: string, budgetId: string, budgetName: string, currency: string, amountMinor: number, description: string, neededBy: string | null, state: RequestState, decidedAt: number | null, decisionNote: string | null, lapsesOn: string | null, createdAt: number, requester: string | null }
  figures: Figures | null
  overMinor: number
  mayDecide: boolean
  approvesAny: boolean
  mayWithdraw: boolean
}
type Refusal = ReturnType<ReturnType<typeof useRefusal>['toRefusal']>

const { t } = useT()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { day } = useDates()
const text = useBudgetText()
const budgetsCrumb = useBudgetsCrumb()
const { data, status, error, refresh } = await useAPI<RequestView>(() => `/api/budgets/requests/${id.value}`, { key: `budgets:request:${id.value}` })
const refusal = ref<Refusal | null>(null)
const shown = (r: Refusal) => { refusal.value = r }
const { approveLabel, approve, decline } = useBudgetsRequestDecision(async () => { await navigateTo('/console/budgets/approvals') }, shown)
const { withdraw } = useBudgetsRequestDecision(refresh, shown)

const request = computed(() => data.value ? { ...data.value.request, overMinor: data.value.overMinor } : null)
const money = (minor: number) => text.money(minor, data.value?.request.currency ?? 'GBP')
const mayApprove = computed(() => !!data.value?.mayDecide && (!data.value.overMinor || data.value.approvesAny))
const approving = ref(false)
const primary = computed(() => mayApprove.value && request.value ? { label: approveLabel(request.value), icon: 'i-lucide-check', loading: approving.value } : undefined)
async function approveIt() {
  refusal.value = null
  approving.value = true
  await approve(request.value!)
  approving.value = false
}
const declining = ref(false)
const actions = computed<DropdownMenuItem[][]>(() => {
  const v = data.value
  if (!v) return []
  const ending = [
    ...(v.mayDecide ? [{ label: t('budgets.screens.approvals.decline'), icon: 'i-lucide-x', onSelect: () => { declining.value = true } }] : []),
    ...(v.mayWithdraw ? [{ label: t('budgets.screens.requests.withdraw'), icon: 'i-lucide-undo-2', color: 'error' as const, onSelect: () => withdraw(request.value!) }] : []),
  ]
  return [[{ label: t('budgets.screens.approvals.open-budget'), icon: 'i-lucide-piggy-bank', to: `/console/budgets/${v.request.budgetId}` }], ...(ending.length ? [ending] : [])]
})
const summary = computed(() => {
  const r = data.value?.request
  if (!r) return []
  return [
    { label: t('budgets.screens.requests.amount'), value: money(r.amountMinor) },
    { label: t('budgets.screens.request.budget'), value: r.budgetName, to: `/console/budgets/${r.budgetId}` },
    { label: t('budgets.screens.requests.line'), value: r.lineName },
    { label: t('budgets.screens.request.asked-by'), value: r.requester ?? t('budgets.screens.request.nobody') },
    { label: t('budgets.screens.request.asked-on'), value: day(r.createdAt) },
    ...(r.neededBy ? [{ label: t('budgets.screens.requests.needed-by'), value: day(r.neededBy) }] : []),
  ]
})
const figures = computed(() => {
  const f = data.value?.figures
  if (!f) return []
  return [
    { label: t('budgets.screens.figures.budgeted'), value: money(f.budgetedMinor) },
    { label: t('budgets.screens.figures.spent'), value: money(f.actualMinor) },
    { label: t('budgets.screens.figures.committed'), value: money(f.committedMinor) },
    { label: t('budgets.screens.figures.pending'), value: money(f.pendingMinor) },
    { label: t('budgets.screens.figures.remaining'), value: money(f.remainingMinor), strong: true, ...(f.over ? { tone: 'warning' as const } : {}) },
  ]
})
const over = computed(() => {
  const v = data.value
  if (!v?.overMinor) return null
  return t(v.approvesAny ? 'budgets.screens.approvals.over' : 'budgets.screens.approvals.needs-treasurer', { amount: money(v.overMinor) })
})
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageRecord
      v-if="data"
      :title="data.request.description"
      :status="text.requestState(data.request.state)"
      :primary="primary"
      :actions="actions"
      :summary="summary"
      record-type="budgets.request"
      :record-id="data.request.id"
      :tabs="[{ id: 'line', label: t('budgets.screens.request.line-tab') }]"
      :trail="[...budgetsCrumb, { label: t('budgets.navigation.approvals.label'), to: '/console/budgets/approvals' }]"
      :checklist="false"
      @primary="approveIt"
    >
      <template #notice>
        <RefusalNotice :refusal="refusal" />
        <UAlert
          v-if="over"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="over"
        />
        <UAlert
          v-if="data.request.decisionNote"
          color="neutral"
          variant="subtle"
          icon="i-lucide-message-square"
          :title="t('budgets.screens.request.decided-because')"
          :description="data.request.decisionNote"
        />
      </template>
      <template #tab-line>
        <PageSection
          :title="t('budgets.screens.request.line-title', { line: data.request.lineName, budget: data.request.budgetName })"
          :description="data.request.lapsesOn && data.request.state === 'approved' ? t('budgets.screens.request.set-aside', { day: day(data.request.lapsesOn) }) : undefined"
        >
          <FactStrip
            v-if="figures.length"
            :facts="figures"
          />
        </PageSection>
      </template>
    </PageRecord>
    <BudgetsRequestDeclineDialog
      v-if="request"
      v-model:open="declining"
      :send="note => decline(request!, note)"
    />
  </DataBoundary>
</template>
