<!-- One loan (S5; wireframe 2): who has it, its window and its lines, each saying whether its item is
     free then, as approval will ask. Approval promises every listed line or none (L7); a line in the
     way is named and can be taken off. The department moves the due date, or answers an ask for more time (L10),
     and sets a production loan's hire fee (CO-44). -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { LoanDetail, LoanLine } from '../../../../../shared/loans'

const { t } = useT()
const { range, day } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<{ loan: LoanDetail }>(() => `/api/inventory/loans/${encodeURIComponent(id.value)}`, { key: `inventory:loan:${id.value}` })
const loan = computed(() => data.value?.loan)
const { refusal, decline, cancel, addLine, removeLine, changeDueBack, refuseMoreTime, open, primary, matchable } = useLoanPage(loan, refresh)
const declining = ref(false)
const redating = ref(false)
const pricing = ref(false)
const { money } = useMoneyText()
const matching = ref<LoanLine | null>(null)
const note = ref('')
const declineForm = useFormRef('declineForm')
const { confirm } = useConfirm()
const wanted = ref('')

const TONE = { draft: 'neutral', requested: 'warning', approved: 'info', out: 'info', returned: 'success', declined: 'neutral', cancelled: 'neutral' } as const
const actions = computed((): DropdownMenuItem[][] => {
  const l = loan.value
  if (!l) return []
  return [
    l.can.approve && l.state === 'requested' ? [{ label: t('inventory.loan.decline'), icon: 'i-lucide-x', onSelect: () => { declining.value = true } }] : [],
    l.can.extend ? [{ label: t('inventory.loan.change-due-back'), icon: 'i-lucide-calendar-clock', onSelect: () => { redating.value = true } }] : [],
    l.can.approve && l.kind === 'production' && !['declined', 'cancelled'].includes(l.state) ? [{ label: t('inventory.loan.hire-fee'), icon: 'i-lucide-receipt', onSelect: () => { pricing.value = true } }] : [],
    l.can.cancel && ['draft', 'requested', 'approved'].includes(l.state) ? [{ label: t('inventory.loan.cancel'), icon: 'i-lucide-ban', color: 'error' as const, onSelect: () => { void cancelIt() } }] : [],
  ].filter(g => g.length)
})
const overdue = computed(() => loan.value?.state === 'out' && loan.value.dueBackAt < Date.now())
// Approval promises every line or none (L7), so the lines in the way are named together, with one press to take them off.
const inTheWay = computed(() => (loan.value?.lineList ?? []).filter(l => l.free && !l.free.free))
async function takeOffInTheWay() {
  for (const line of inTheWay.value) if (!await removeLine(line)) return
}
const summary = computed(() => {
  const l = loan.value
  if (!l) return []
  return [
    { label: t('inventory.item.department'), value: l.department },
    { label: t('inventory.loan.window'), value: range(l.startsAt, l.dueBackOn) },
    { label: t('inventory.loan.kind'), value: t(`inventory.loan-kinds.${l.kind}`), to: l.productionId ? `/console/programme/productions/${l.productionId}?tab=inventory.production` : undefined },
    ...l.borrowerEmail ? [{ label: t('inventory.loan.contact'), value: l.borrowerEmail, to: `mailto:${l.borrowerEmail}` }] : [],
    { label: t('inventory.loan.lines'), value: String(l.lines) },
    ...l.hireFeeMinor ? [{ label: t('inventory.loan.hire-fee'), value: money(l.hireFeeMinor, l.currency) }] : [],
  ]
})
const freeBadge = (line: LoanLine) => !line.free
  ? null
  : line.free.free
    ? { tone: 'success' as const, label: t('inventory.loan.free') }
    : { tone: 'danger' as const, label: t(`inventory.loan.unfree.${line.free.reason}`) }
const lineName = (line: LoanLine) => line.tag ? `${line.tag} · ${line.name}` : (line.wanted ?? '')
const lineState = (line: LoanLine) => [t(`inventory.line-states.${line.state}`), line.quantity > 1 ? t('inventory.items.quantity', { count: line.quantity }) : null].filter(Boolean).join(' · ')
const lineActions = (line: LoanLine) => [
  ...matchable(line) ? [{ label: t('inventory.loan.match'), icon: 'i-lucide-link', onSelect: () => { matching.value = line } }] : [],
  ...removable(line) ? [{ label: t('inventory.loan.remove-line'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => { void removeLine(line) } }] : [],
]
const removable = (line: LoanLine) => !!loan.value?.can.edit && !line.withLineId && ['wanted', 'listed', 'promised'].includes(line.state) && loan.value.state !== 'out'
async function sendDecline() {
  if (await decline(note.value)) declining.value = false
}
async function pickDueBack(dueBackOn: string) {
  if (await changeDueBack(dueBackOn)) redating.value = false
}
async function cancelIt() {
  const l = loan.value
  if (l && await confirm({ verb: t('inventory.loan.cancel-confirm.verb'), thing: t('inventory.loan.cancel-confirm.thing', { borrower: l.borrower || t('inventory.loans.no-borrower') }), consequence: t('inventory.loan.cancel-confirm.consequence'), button: t('inventory.loan.cancel') })) await cancel()
}
async function addWanted() {
  if (wanted.value.trim() && await addLine({ wanted: wanted.value.trim() })) wanted.value = ''
}
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageRecord
        :title="d.loan.borrower || t('inventory.loans.no-borrower')"
        :status="overdue ? { label: t('inventory.loans.overdue'), tone: 'danger' } : { label: t(`inventory.loan-states.${d.loan.state}`), tone: TONE[d.loan.state] }"
        :primary="primary"
        :actions="actions"
        :summary="summary"
        record-type="inventory.loan"
        :record-id="d.loan.id"
        :tabs="[{ id: 'lines', label: t('inventory.loan.lines') }]"
        :trail="[{ label: t('inventory.navigation.loans.label'), to: '/console/inventory/loans' }]"
        @primary="primary?.run?.()"
      >
        <template #tab-lines>
          <div class="max-w-3xl space-y-4">
            <RefusalNotice
              v-if="!declining && !redating"
              :refusal="refusal"
            />
            <p
              v-if="d.loan.purpose"
              class="text-sm"
            >
              {{ d.loan.purpose }}
            </p>
            <UAlert
              v-if="d.loan.moreTimeOn && d.loan.can.extend"
              color="warning"
              variant="subtle"
              icon="i-lucide-calendar-clock"
              :title="t('inventory.loan.more-time-asked', { day: day(d.loan.moreTimeOn) })"
              :actions="[
                { label: t('inventory.loan.extend-to', { day: day(d.loan.moreTimeOn) }), color: 'neutral', variant: 'outline', loadingAuto: true, onClick: () => changeDueBack(d.loan.moreTimeOn!) },
                { label: t('inventory.loan.say-no'), color: 'neutral', variant: 'ghost', loadingAuto: true, onClick: () => refuseMoreTime() },
              ]"
            />
            <UAlert
              v-if="d.loan.declineNote"
              color="neutral"
              variant="subtle"
              :title="t('inventory.loan.decline-note')"
              :description="d.loan.declineNote"
            />
            <UAlert
              v-if="inTheWay.length && d.loan.can.edit"
              color="warning"
              variant="subtle"
              icon="i-lucide-circle-alert"
              :title="t('inventory.loan.in-the-way', { count: inTheWay.length })"
              :description="t('inventory.loan.in-the-way-help')"
              :actions="[{ label: t('inventory.loan.take-off', { count: inTheWay.length }), color: 'neutral', variant: 'outline', loadingAuto: true, onClick: () => takeOffInTheWay() }]"
            />
            <EmptyState
              v-if="!d.loan.lineList.length"
              icon="i-lucide-list"
              :title="t('inventory.loan.no-lines')"
            />
            <RecordList
              v-else
              :label="t('inventory.loan.lines')"
            >
              <RecordListItem
                v-for="line in d.loan.lineList"
                :key="line.id"
                :to="line.itemId ? `/console/inventory/items/${line.itemId}` : undefined"
                :icon="line.itemId ? 'i-lucide-package' : 'i-lucide-message-square-text'"
                :name="lineName(line)"
                :description="lineState(line)"
                :muted="line.state === 'cancelled'"
              >
                <StatusBadge
                  v-if="freeBadge(line)"
                  :tone="freeBadge(line)!.tone"
                  :label="freeBadge(line)!.label"
                />
                <template
                  v-if="lineActions(line).length"
                  #trailing
                >
                  <RowActions
                    :items="lineActions(line)"
                    :label="t('inventory.loan.actions-for', { name: lineName(line) })"
                  />
                </template>
              </RecordListItem>
            </RecordList>
            <UForm
              v-if="open && d.loan.can.edit"
              class="flex flex-wrap items-end gap-2"
              :state="{ wanted }"
              :validate="() => needs({ wanted: wanted.trim() })"
              novalidate
              @submit="addWanted"
            >
              <UFormField
                name="wanted"
                :label="t('inventory.loan.add-wanted')"
              >
                <UInput
                  v-model="wanted"
                  maxlength="200"
                  class="min-w-72"
                />
              </UFormField>
              <UButton
                type="submit"
                color="neutral"
                variant="outline"
                :label="t('inventory.loan.add')"
              />
            </UForm>
          </div>
        </template>
      </PageRecord>
      <InventoryHireFeeDialog
        v-model:open="pricing"
        :loan-id="d.loan.id"
        :hire-fee-minor="d.loan.hireFeeMinor"
        :currency="d.loan.currency"
        @saved="refresh()"
      />
      <InventoryMatchDialog
        v-model:line="matching"
        :loan-id="d.loan.id"
        @matched="refresh()"
      />
      <InventoryDueBackDialog
        v-model:open="redating"
        :title="t('inventory.loan.change-due-back')"
        :help="t('inventory.loan.change-due-back-help')"
        :action="t('inventory.loan.change-due-back')"
        :due-back-on="d.loan.dueBackOn"
        :refusal="refusal"
        :save="pickDueBack"
      />
      <UModal
        v-model:open="declining"
        :title="t('inventory.loan.decline')"
      >
        <template #body>
          <UForm
            id="inventory-decline"
            ref="declineForm"
            class="space-y-4"
            :state="{ note }"
            novalidate
            @submit="sendDecline"
          >
            <RefusalNotice :refusal="refusal" />
            <UFormField
              name="note"
              :label="t('inventory.loan.decline-note')"
              :help="t('inventory.loan.decline-help')"
            >
              <UTextarea
                v-model="note"
                maxlength="500"
                :rows="3"
              />
            </UFormField>
          </UForm>
        </template>
        <template #footer>
          <UButton
            type="submit"
            form="inventory-decline"
            color="error"
            :loading="declineForm?.loading"
            :label="t('inventory.loan.decline')"
          />
        </template>
      </UModal>
    </template>
  </DataBoundary>
</template>
