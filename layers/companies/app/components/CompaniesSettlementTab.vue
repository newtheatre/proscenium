<!-- An engagement's Settlement tab for finance (CO-30 to CO-34): the current version's figures and its
     next step (propose, approve, record a payment), the deposit (CO-35), then earlier versions. Approving is never the
     preparer's (S7), so the server only offers it to someone else. Other modules' notes follow (BC-41). -->
<script setup lang="ts">
import type { SettlementVersion } from '../../shared/views'

const props = defineProps<{ engagementId: string, currency: string, closed?: boolean }>()
const { t } = useT()
const dates = useDates()
const { confirm } = useConfirm()
const { money } = useMoneyText()
const { offer } = useUndo()
const { stateBadge, balanceWords, preparedWords } = useSettlementWords()
const { data, status, error, refresh, current, refusal, propose, approve } = await useSettlement(() => props.engagementId)
const deposit = await useDeposit(() => props.engagementId)
const keepUpTo = computed(() => ['held', 'kept', 'part-kept', 'returned'].includes(deposit.data.value?.state ?? '') ? deposit.data.value!.amountMinor : 0)
const final = computed(() => ['approved', 'paid'].includes(current.value?.state ?? ''))
// S10: with Invoices on, only an approved version whose invoice or bill is not issued yet.
const correctable = computed(() => final.value && (!data.value?.invoicing || (current.value?.state === 'approved' && !current.value.invoiced)))
const correcting = ref(false)
const keptNow = computed(() => -(current.value?.lines.filter(l => l.kind === 'deposit-kept').reduce((n, l) => n + l.amountMinor, 0) ?? 0))
function prepare(correct: boolean) {
  correcting.value = correct
  preparing.value = true
}
watch(() => current.value?.state, () => void deposit.refresh())
const preparing = ref(false)
const paying = ref(false)
const earlier = computed(() => data.value?.versions.filter(v => v.id !== current.value?.id) ?? [])

async function approveIt(v: SettlementVersion) {
  if (!await confirm({ verb: t('companies.settlements.approve'), thing: t('companies.settlements.version', { version: v.version }), consequence: balanceWords(v), button: t('companies.settlements.approve') })) return
  await approve(v)
}
function prepared() {
  void refresh()
  offer(t('companies.settlements.prepared'))
}
function recorded(paid: boolean) {
  void refresh()
  offer(t(paid ? 'companies.settlements.paid-in-full' : 'companies.settlements.payment-recorded'))
}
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
      class="space-y-6"
    >
      <RefusalNotice :refusal="refusal" />
      <PageSection
        :title="current ? t('companies.settlements.version', { version: current.version }) : t('companies.tabs.settlement')"
        :description="current ? preparedWords(current) : undefined"
      >
        <template #actions>
          <StatusBadge
            v-if="current"
            v-bind="stateBadge(current)"
          />
          <UButton
            v-if="data.canPrepare && !closed && !final"
            :label="current ? t('companies.settlements.prepare-again') : t('companies.settlements.prepare')"
            icon="i-lucide-calculator"
            color="neutral"
            variant="outline"
            @click="prepare(false)"
          />
          <UButton
            v-if="data.canPrepare && correctable"
            :label="t('companies.settlements.correct')"
            icon="i-lucide-pencil-line"
            color="neutral"
            variant="outline"
            @click="prepare(true)"
          />
        </template>
        <EmptyState
          v-if="!current"
          :title="t('companies.settlements.none-yet')"
          :description="t('companies.settlements.none-yet-description')"
          icon="i-lucide-scale"
        />
        <div
          v-else
          class="space-y-4"
        >
          <UAlert
            v-if="current.state === 'queried' && current.queryNote"
            color="warning"
            variant="subtle"
            icon="i-lucide-message-circle-question"
            :title="t('companies.settlements.queried-title')"
            :description="current.queryNote"
          />
          <CompaniesSettlementLines :version="current" />
          <ul
            v-if="current.payments.length"
            class="space-y-1 text-sm text-muted"
          >
            <li
              v-for="p in current.payments"
              :key="p.id"
            >
              {{ t('companies.settlements.payment-line', { amount: money(p.amountMinor, current.currency), method: t(`companies.settlements.methods.${p.method}`), when: dates.day(p.createdAt) }) }}{{ p.reference ? ` · ${p.reference}` : '' }}
            </li>
          </ul>
          <div class="flex flex-wrap gap-2">
            <UButton
              v-if="data.canPrepare && ['draft', 'queried'].includes(current.state)"
              :label="t('companies.settlements.propose')"
              icon="i-lucide-send"
              loading-auto
              @click="propose(current)"
            />
            <UButton
              v-if="current.canApprove && ['proposed', 'agreed'].includes(current.state)"
              :label="t('companies.settlements.approve')"
              icon="i-lucide-badge-check"
              loading-auto
              @click="approveIt(current)"
            />
            <UButton
              v-if="current.canRecordPayment && !data.invoicing && current.outstandingMinor > 0"
              :label="t(current.paysOut ? 'companies.settlements.record-out' : 'companies.settlements.record-in')"
              icon="i-lucide-banknote"
              color="neutral"
              variant="outline"
              @click="paying = true"
            />
          </div>
        </div>
      </PageSection>
      <CompaniesDepositSection :engagement-id="engagementId" />
      <CompaniesSettlementNotes :notes="data.notes" />
      <PageSection
        v-if="earlier.length"
        :title="t('companies.settlements.earlier')"
      >
        <RecordList
          :label="t('companies.settlements.earlier')"
          flush
        >
          <RecordListItem
            v-for="v in earlier"
            :key="v.id"
            :name="t('companies.settlements.version', { version: v.version })"
            :description="balanceWords(v)"
            muted
          >
            <StatusBadge v-bind="stateBadge(v)" />
          </RecordListItem>
        </RecordList>
      </PageSection>
      <CompaniesPrepareSettlementDialog
        v-model:open="preparing"
        :engagement-id="engagementId"
        :currency="currency"
        :replacing="current?.version ?? null"
        :correcting="correcting"
        :keep-up-to="keepUpTo"
        :kept-now="correcting ? keptNow : 0"
        @prepared="prepared"
      />
      <CompaniesSettlementPaymentDialog
        v-if="current"
        v-model:open="paying"
        :version="current"
        @recorded="recorded"
      />
    </div>
  </DataBoundary>
</template>
