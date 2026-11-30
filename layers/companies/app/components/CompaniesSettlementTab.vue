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
const { stateBadge, balanceWords } = useSettlementWords()
const { data, status, error, refresh, current, refusal, propose, approve } = await useSettlement(() => props.engagementId)
const deposit = await useDeposit(() => props.engagementId)
const keepUpTo = computed(() => deposit.data.value?.state === 'held' ? deposit.data.value.amountMinor : 0)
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
        :description="current?.preparer ? t('companies.settlements.prepared-by', { name: current.preparer }) : undefined"
      >
        <template #actions>
          <StatusBadge
            v-if="current"
            v-bind="stateBadge(current)"
          />
          <UButton
            v-if="data.canPrepare && !closed && !['approved', 'paid'].includes(current?.state ?? '')"
            :label="current ? t('companies.settlements.prepare-again') : t('companies.settlements.prepare')"
            icon="i-lucide-calculator"
            color="neutral"
            variant="outline"
            @click="preparing = true"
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
              :label="t(current.balanceMinor > 0 ? 'companies.settlements.record-out' : 'companies.settlements.record-in')"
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
        <RecordList :label="t('companies.settlements.earlier')">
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
        :keep-up-to="keepUpTo"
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
