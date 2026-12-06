<!-- Approvals (BC-16, BC-21): claims and requests to spend waiting on this person, oldest first: on
     the budgets they hold, or every one for the treasurer, never their own. Each shows how far over
     budget approving it would go; over budget, only the treasurer approves, and a holder sees who it
     needs. A claim opens for review beside its receipts, marked when late or not asked for first. A
     request opens on its own page; Approve sits on its row and Decline, with a note, in its menu. -->
<script setup lang="ts">
interface WaitingClaim { id: string, number: string | null, title: string, claimant: string | null, currency: string, totalMinor: number, submittedAt: number | null, overMinor: number, late: boolean, notAskedFirst: boolean }
interface Waiting { id: string, lineName: string, budgetId: string, budgetName: string, currency: string, amountMinor: number, description: string, neededBy: string | null, createdAt: number, overMinor: number }

const { t } = useT()
const budgetsCrumb = useBudgetsCrumb()
const { day } = useDates()
const text = useBudgetText()
const { data, status, error, refresh } = await useAPI<{ requests: Waiting[], claims: WaitingClaim[], approvesAny: boolean }>('/api/budgets/approvals', { key: 'budgets:approvals' })

function describe(r: Waiting) {
  return [
    text.money(r.amountMinor, r.currency),
    `${r.budgetName}: ${r.lineName}`,
    r.neededBy ? t('budgets.screens.approvals.needed-by', { day: day(r.neededBy) }) : null,
    t('budgets.screens.approvals.asked', { day: day(r.createdAt) }),
  ].filter(Boolean).join(' · ')
}
function describeClaim(c: WaitingClaim) {
  return [c.claimant, c.submittedAt ? t('budgets.screens.approvals.submitted', { day: day(c.submittedAt) }) : null, c.late ? t('budgets.screens.claims.late') : null, c.notAskedFirst ? t('budgets.screens.claims.not-asked-first') : null].filter(Boolean).join(' · ')
}
const approveInFull = useApproveInFull(async () => { await refresh() })
// Over budget, a holder cannot approve; the treasurer approves on the claim's page, where the figure is shown.
const claimActions = (c: WaitingClaim) => [
  { label: t('budgets.screens.approvals.open'), icon: 'i-lucide-external-link', to: `/console/budgets/claims/${c.id}` },
  ...(c.overMinor ? [] : [{ label: t('budgets.screens.approvals.approve-in-full', { amount: text.money(c.totalMinor, c.currency) }), icon: 'i-lucide-check', onSelect: () => approveInFull(c.id) }]),
]
const empty = computed(() => !!data.value && !data.value.requests.length && !data.value.claims.length)
const mayApprove = (r: Waiting) => !r.overMinor || !!data.value?.approvesAny
const { approveLabel, approve, decline } = useBudgetsRequestDecision(refresh)
// Approve stays on the row for the common case; Decline, with its note, and the budget are in the menu.
const actions = (r: Waiting) => [
  { label: t('budgets.screens.approvals.decline'), icon: 'i-lucide-x', onSelect: () => { declining.value = r } },
  { label: t('budgets.screens.approvals.open-budget'), icon: 'i-lucide-piggy-bank', to: `/console/budgets/${r.budgetId}` },
]
const declining = ref<Waiting | null>(null)
</script>

<template>
  <PageFrame
    :title="t('budgets.navigation.approvals.label')"
    :trail="budgetsCrumb"
    :description="t('budgets.screens.approvals.help')"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="data && empty"
        icon="i-lucide-inbox"
        :title="t('budgets.screens.approvals.none')"
      />
      <div
        v-else-if="data"
        class="space-y-6"
      >
        <PageSection
          v-if="data.claims.length"
          :title="t('budgets.screens.approvals.claims')"
        >
          <RecordList
            :label="t('budgets.screens.approvals.claims')"
          >
            <RecordListItem
              v-for="c in data.claims"
              :key="c.id"
              icon="i-lucide-receipt"
              :name="c.number ? t('budgets.screens.claims.numbered', { number: c.number, title: c.title }) : c.title"
              :description="[text.money(c.totalMinor, c.currency), describeClaim(c)].filter(Boolean).join(' · ')"
              :to="`/console/budgets/claims/${c.id}`"
            >
              <template #below>
                <span
                  v-if="c.overMinor"
                  class="text-sm text-warning"
                >
                  {{ data.approvesAny ? t('budgets.screens.approvals.over', { amount: text.money(c.overMinor, c.currency) }) : t('budgets.screens.approvals.needs-treasurer', { amount: text.money(c.overMinor, c.currency) }) }}
                </span>
              </template>
              <template #trailing>
                <RowActions
                  :items="claimActions(c)"
                  :label="t('budgets.screens.approvals.claim-actions', { claim: c.number ?? c.title })"
                />
              </template>
            </RecordListItem>
          </RecordList>
        </PageSection>
        <PageSection
          v-if="data.requests.length"
          :title="t('budgets.screens.approvals.requests')"
        >
          <RecordList
            :label="t('budgets.screens.approvals.requests')"
          >
            <RecordListItem
              v-for="r in data.requests"
              :key="r.id"
              icon="i-lucide-hand-coins"
              :name="r.description"
              :description="describe(r)"
              :to="`/console/budgets/requests/${r.id}`"
            >
              <template #below>
                <span
                  v-if="r.overMinor"
                  class="text-sm text-warning"
                >
                  {{ mayApprove(r) ? t('budgets.screens.approvals.over', { amount: text.money(r.overMinor, r.currency) }) : t('budgets.screens.approvals.needs-treasurer', { amount: text.money(r.overMinor, r.currency) }) }}
                </span>
              </template>
              <template #trailing>
                <UButton
                  v-if="mayApprove(r)"
                  :label="approveLabel(r)"
                  :aria-label="t('budgets.screens.approvals.approve-this', { action: approveLabel(r), request: r.description })"
                  icon="i-lucide-check"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  loading-auto
                  @click="approve(r)"
                />
                <RowActions
                  :items="actions(r)"
                  :label="t('budgets.screens.approvals.actions', { request: r.description })"
                />
              </template>
            </RecordListItem>
          </RecordList>
        </PageSection>
      </div>
    </DataBoundary>

    <BudgetsRequestDeclineDialog
      :open="!!declining"
      :send="note => decline(declining!, note)"
      @update:open="v => { if (!v) declining = null }"
    />
  </PageFrame>
</template>
