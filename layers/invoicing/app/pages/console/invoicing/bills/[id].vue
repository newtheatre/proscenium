<!-- One bill (wireframe S4). A draft opens in its editor beside the supplier's file, with Submit once
     the file is attached; a submitted one shows Approve and Send back to anyone but whoever logged it
     (rule I-10); a bill sent back shows the approver's reason at the top. An approved one takes its
     payments (IE-22) until nothing is owed, and may be credited by the supplier's credit note (IE-15),
     which someone else approves; money the supplier then owes back is recorded on the credit note. -->
<script setup lang="ts">
import type { BillView } from '../../../../composables/useBill'

const route = useRoute()
const id = computed(() => String(route.params.id))
const { t } = useT()
const { day } = useDates()
const { confirm } = useConfirm()
const text = useInvoiceText()
const { data, status, error, refresh, bill, save, remove, attach, submit, approve, sendBack } = await useBill(id)
const { currency: theatreCurrency } = await useMoney()
const money = (minor: number) => text.money(minor, bill.value?.currency ?? theatreCurrency.value)
const note = computed(() => bill.value?.kind === 'credit_note')
const BILL_TONES = { draft: 'neutral', submitted: 'warning', open: 'info', closed: 'success' } as const
const title = computed(() => {
  const b = bill.value
  if (b?.kind === 'credit_note') return t('invoicing.screens.supplier-credit.numbered', { number: b.number ?? '', name: b.billToName })
  return b?.number ? t('invoicing.screens.bills.numbered', { number: b.number, name: b.billToName }) : b?.billToName ?? ''
})
const editing = computed(() => !!data.value?.canEdit && !!data.value.choices)
const saved = computed(() => data.value ? { bill: data.value.bill, lines: data.value.lines } : undefined)
const returning = ref(false)
const paying = ref(false)
const crediting = ref(false)
const receiving = ref(false)
const toast = useToast()
// The list's row menu sends ?then=payment to open the payment dialog once the bill is here.
function openAsked() {
  if (!data.value || route.query.then !== 'payment') return
  paying.value = !!data.value.pay
  void navigateTo({ query: {} }, { replace: true })
}
onMounted(openAsked)
watch(data, openAsked)

async function deleteBill() {
  if (await confirm({ verb: t('invoicing.screens.draft.delete'), thing: title.value, consequence: t('invoicing.screens.bill.delete-consequence') })) await remove()
}
async function discardNote() {
  if (await confirm({ verb: t('invoicing.screens.supplier-credit.discard'), thing: title.value, consequence: t('invoicing.screens.supplier-credit.discard-consequence') })) await remove()
}
async function noted(made: { creditNoteId: string }) {
  toast.add({ title: t('invoicing.screens.supplier-credit.logged'), color: 'success' })
  await navigateTo(`/console/invoicing/bills/${made.creditNoteId}`)
}
async function approveBill() {
  if (await confirm({ verb: t('invoicing.screens.bill.approve'), thing: title.value, consequence: t('invoicing.screens.bill.approve-consequence', { amount: money(bill.value!.totalMinor) }), button: t('invoicing.screens.bill.approve') })) await approve()
}

const actions = computed(() => [
  ...(data.value?.canSubmit ? [{ label: t('invoicing.screens.bill.submit'), icon: 'i-lucide-send', onSelect: submit }] : []),
  ...(data.value?.canApprove ? [{ label: t('invoicing.screens.bill.approve'), icon: 'i-lucide-check', onSelect: approveBill }] : []),
  ...(data.value?.pay ? [{ label: t('invoicing.screens.bill.pay'), icon: 'i-lucide-banknote', onSelect: () => { paying.value = true } }] : []),
  ...(data.value?.canReceive ? [{ label: t('invoicing.screens.supplier-credit.receive'), icon: 'i-lucide-banknote', onSelect: () => { receiving.value = true } }] : []),
])
const menu = computed(() => [
  ...(data.value?.canSubmit ? [{ label: t('invoicing.screens.draft.delete'), icon: 'i-lucide-trash-2', onSelect: deleteBill }] : []),
  ...(data.value?.canDiscard ? [{ label: t('invoicing.screens.supplier-credit.discard'), icon: 'i-lucide-trash-2', onSelect: discardNote }] : []),
  ...(data.value?.canCredit ? [{ label: t('invoicing.screens.supplier-credit.log'), icon: 'i-lucide-receipt', onSelect: () => { crediting.value = true } }] : []),
  ...(data.value?.canApprove ? [{ label: t('invoicing.screens.bill.return'), icon: 'i-lucide-undo-2', onSelect: () => { returning.value = true } }] : []),
])
const facts = computed(() => {
  const b = bill.value
  if (!b) return []
  return [
    { label: t('invoicing.screens.invoices.total'), value: money(b.totalMinor) },
    ...(b.state === 'open' ? [{ label: t(note.value ? 'invoicing.screens.supplier-credit.owed-back' : 'invoicing.screens.bill.owed'), value: money(b.totalMinor - b.allocatedMinor) }] : []),
    ...(b.taxMinor ? [{ label: t('invoicing.screens.invoices.vat'), value: money(b.taxMinor) }] : []),
    ...(b.issueOn ? [{ label: t('invoicing.screens.bill.issue-on'), value: day(b.issueOn) }] : []),
    ...(b.dueOn ? [{ label: t('invoicing.screens.bill.due-on'), value: day(b.dueOn) }] : []),
  ]
})
const paymentLine = (p: BillView['payments'][number]) => [
  t('invoicing.screens.bill.payment-line', { method: t(`invoicing.screens.bill-payment.methods.${p.method}`), date: day(p.paidOn) }),
  p.reference,
  p.reversed ? t('invoicing.screens.bill.payment-reversed') : null,
].filter(Boolean).join(' · ')
const lineDescription = (l: BillView['lines'][number]) => [
  t('invoicing.screens.invoices.line-sum', { quantity: l.quantityMilli / 1000, price: money(l.unitMinor) }), // not-policy: thousandths
  l.taxMinor ? t('invoicing.screens.invoices.line-vat', { amount: money(l.taxMinor) }) : null,
  data.value?.choices?.budgetLines?.find(b => b.id === l.budgetLineId)?.name ?? null,
].filter(Boolean).join(' · ')
</script>

<template>
  <PageFrame
    :title="title"
    :trail="[{ label: t('invoicing.navigation.bills.label'), to: '/console/invoicing/bills' }]"
    width="reading"
  >
    <template
      v-if="bill && !editing"
      #status
    >
      <StatusBadge
        :tone="BILL_TONES[bill.state]"
        :label="t(`invoicing.screens.${note ? 'supplier-credit' : 'bills'}.states.${bill.state}`)"
      />
    </template>
    <template #primary>
      <PageActions
        :actions="actions"
        :menu="menu"
      />
    </template>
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
        <UAlert
          v-if="data.bill.returnedNote && data.bill.state === 'draft'"
          color="warning"
          variant="subtle"
          icon="i-lucide-undo-2"
          :title="t('invoicing.screens.bill.returned-title')"
          :description="data.bill.returnedNote"
        />
        <p
          v-if="data.bill.state === 'submitted' && data.mine"
          class="text-sm text-muted"
        >
          {{ t('invoicing.screens.bill.waiting-other') }}
        </p>
        <UAlert
          v-if="data.bill.sourceModule"
          color="neutral"
          variant="subtle"
          icon="i-lucide-lock"
          :title="t('invoicing.screens.bill.raised-title')"
          :description="t('invoicing.screens.bill.raised-help')"
        />
        <InvoicingBillFile
          v-else
          :url="data.fileUrl"
          :can-change="data.canEdit"
          :attach="attach"
        />
        <InvoicingBillEditor
          v-if="editing"
          :choices="data.choices!"
          :saved="saved"
          :currency="data.bill.currency"
          :save-label="t('invoicing.screens.draft.save')"
          :submit="save"
        />
        <template v-else>
          <FactStrip :facts="facts" />
          <PageSection :title="t('invoicing.screens.draft.lines')">
            <RecordList
              :label="t('invoicing.screens.draft.lines')"
              flush
            >
              <RecordListItem
                v-for="l in data.lines"
                :key="l.id"
                icon="i-lucide-list"
                :name="l.description"
                :description="lineDescription(l)"
              >
                <span class="text-sm tabular-nums">{{ money(l.netMinor) }}</span>
              </RecordListItem>
            </RecordList>
            <UAlert
              v-for="o in data.overBudget"
              :key="o.position"
              class="mt-3"
              color="warning"
              variant="subtle"
              icon="i-lucide-triangle-alert"
              :description="t('invoicing.screens.bill.over-budget', { amount: money(o.overByMinor), line: o.lineName })"
            />
          </PageSection>
          <InvoicingCreditNotes
            :notes="data.creditNotes"
            :credits="data.credits"
            :currency="data.bill.currency"
            base="bills"
          />
          <PageSection
            v-if="data.payments.length"
            :title="t('invoicing.screens.bill.payments')"
          >
            <RecordList
              :label="t('invoicing.screens.bill.payments')"
              flush
            >
              <RecordListItem
                v-for="p in data.payments"
                :key="p.id"
                icon="i-lucide-banknote"
                :name="money(p.amountMinor)"
                :description="paymentLine(p)"
              />
            </RecordList>
          </PageSection>
          <p
            v-if="data.bill.internalNote"
            class="whitespace-pre-line text-sm text-muted"
          >
            {{ t('invoicing.screens.invoices.internal', { note: data.bill.internalNote }) }}
          </p>
        </template>
      </div>
    </DataBoundary>
    <InvoicingBillReturnDialog
      v-model:open="returning"
      :send="sendBack"
    />
    <InvoicingBillPaymentDialog
      v-if="data?.pay"
      v-model:open="paying"
      :path="`/api/invoicing/bills/${data.bill.id}/pay`"
      :help="t('invoicing.screens.bill-payment.help', { name: data.bill.billToName, amount: text.money(data.bill.totalMinor - data.bill.allocatedMinor, data.bill.currency) })"
      :owed-minor="data.bill.totalMinor - data.bill.allocatedMinor"
      :currency="data.bill.currency"
      :methods="data.pay.methods"
      :payee="data.pay.payee"
      @recorded="refresh()"
    />
    <InvoicingCreditDialog
      v-if="data?.canCredit"
      v-model:open="crediting"
      :invoice-id="data.bill.id"
      :lines="data.lines"
      :creditable-minor="data.creditableMinor"
      :currency="data.bill.currency"
      supplier
      @credited="noted"
    />
    <InvoicingPaymentDialog
      v-if="data?.canReceive"
      v-model:open="receiving"
      :invoice-id="data.bill.id"
      :outstanding-minor="data.bill.totalMinor - data.bill.allocatedMinor"
      :currency="data.bill.currency"
      :accounts="data.paymentAccounts"
      @recorded="refresh()"
    />
  </PageFrame>
</template>
