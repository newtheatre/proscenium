<!-- Expenses in the members' area (BC-15, BC-19): the person's own claims and requests to spend, open
     ones first, each with where it has got to. "Make a claim" opens the first item, and saving it makes the
     draft and opens it; "Ask to
     spend" makes a request; a request nothing has been spent against can be withdrawn. -->
<script setup lang="ts">
import type { ClaimState } from '../../../composables/useBudgetText'
import type { MyClaim } from '../../../components/BudgetsMyClaimRow.vue'
import type { MyRequest, RequestState } from '../../../components/BudgetsMyRequestRow.vue'

interface OfferedLine { id: string, name: string, budgetId: string, budgetName: string, currency: string }
interface Category { id: string, name: string, description: string }
interface TaxCode { code: string, label: string, rateBp: number }

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<{ canClaim: boolean, canRequest: boolean, claims: MyClaim[], requests: MyRequest[], lines: OfferedLine[], categories: Category[], taxCodes: TaxCode[] }>('/api/budgets/expenses', { key: 'budgets:expenses' })
const { currency } = await useMoney()
const asking = ref(false)
const claiming = ref(false)
const approvedRequests = computed(() => (data.value?.requests ?? []).filter(r => r.state === 'approved'))
const SETTLED_CLAIMS: ClaimState[] = ['paid', 'declined', 'withdrawn', 'voided']
const SETTLED_REQUESTS: RequestState[] = ['declined', 'withdrawn', 'fulfilled', 'lapsed']
const openClaims = computed(() => (data.value?.claims ?? []).filter(c => !SETTLED_CLAIMS.includes(c.state)))
const openRequests = computed(() => (data.value?.requests ?? []).filter(r => !SETTLED_REQUESTS.includes(r.state)))
const settledClaims = computed(() => (data.value?.claims ?? []).filter(c => SETTLED_CLAIMS.includes(c.state)))
const settledRequests = computed(() => (data.value?.requests ?? []).filter(r => SETTLED_REQUESTS.includes(r.state)))
const showSettled = ref(false)
const empty = computed(() => !!data.value && !data.value.claims.length && !data.value.requests.length)
const actions = computed(() => [
  ...(data.value?.canClaim ? [{ label: t('budgets.screens.claims.make'), icon: 'i-lucide-receipt', disabled: !data.value.lines.length, onSelect: () => { claiming.value = true } }] : []),
  ...(data.value?.canRequest ? [{ label: t('budgets.screens.requests.ask'), icon: 'i-lucide-hand-coins', disabled: !data.value.lines.length, onSelect: () => { asking.value = true } }] : []),
])

async function withdraw(r: MyRequest) {
  const sure = await confirm({ verb: t('budgets.screens.requests.withdraw'), thing: r.description, consequence: t('budgets.screens.requests.withdraw-consequence'), button: t('budgets.screens.requests.withdraw') })
  if (!sure) return
  try {
    await $api(`/api/budgets/requests/${r.id}/withdraw` as string, { method: 'POST', body: {} })
    toast.add({ title: t('budgets.screens.requests.withdrawn'), color: 'success' })
    await refresh()
  }
  catch (e) {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
  }
}
async function asked() {
  toast.add({ title: t('budgets.screens.requests.sent'), color: 'success' })
  await refresh()
}
</script>

<template>
  <PageFrame
    :title="t('budgets.navigation.expenses.label')"
    :description="t('budgets.screens.requests.page-help')"
  >
    <template #primary>
      <PageActions :actions="actions" />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="data && empty"
        icon="i-lucide-receipt"
        :title="t('budgets.screens.requests.none')"
        :description="t(data.lines.length ? 'budgets.screens.requests.none-help' : 'budgets.screens.requests.no-lines')"
        :action="data.canClaim && data.lines.length ? { label: t('budgets.screens.claims.make'), icon: 'i-lucide-receipt', onClick: () => { claiming = true } } : undefined"
      />
      <div
        v-else-if="data"
        class="space-y-6"
      >
        <PageSection
          v-if="openClaims.length"
          :title="t('budgets.screens.claims.yours')"
        >
          <RecordList
            :label="t('budgets.screens.claims.yours')"
            flush
          >
            <BudgetsMyClaimRow
              v-for="c in openClaims"
              :key="c.id"
              :claim="c"
            />
          </RecordList>
        </PageSection>
        <PageSection
          v-if="openRequests.length"
          :title="t('budgets.screens.requests.yours')"
        >
          <RecordList
            :label="t('budgets.screens.requests.yours')"
            flush
          >
            <BudgetsMyRequestRow
              v-for="r in openRequests"
              :key="r.id"
              :request="r"
              @withdraw="withdraw(r)"
            />
          </RecordList>
        </PageSection>
        <CollapsibleDivider
          v-model:open="showSettled"
          :label="t('budgets.screens.claims.settled')"
          :count="settledClaims.length + settledRequests.length"
        >
          <RecordList :label="t('budgets.screens.claims.settled')">
            <BudgetsMyClaimRow
              v-for="c in settledClaims"
              :key="c.id"
              :claim="c"
              muted
            />
            <BudgetsMyRequestRow
              v-for="r in settledRequests"
              :key="r.id"
              :request="r"
              muted
            />
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <BudgetsClaimItemDialog
      v-model:open="claiming"
      :claim-id="null"
      :item="null"
      :lines="data?.lines ?? []"
      :categories="data?.categories ?? []"
      :tax-codes="data?.taxCodes ?? []"
      :requests="approvedRequests"
      :currency="currency"
      @saved="(claimId: string) => navigateTo(`/members/expenses/claims/${claimId}`)"
    />
    <BudgetsRequestDialog
      v-model:open="asking"
      :lines="data?.lines ?? []"
      @saved="asked"
    />
  </PageFrame>
</template>
