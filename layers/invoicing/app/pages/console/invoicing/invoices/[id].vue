<!-- One invoice or credit note (wireframe S2). A draft opens in its editor, with Issue beside it and
     Delete in the menu. An issued one shows who it is to, its lines, what has been paid and when, and
     Record a payment while anything is owed; a credit note offers to give back what is left (IE-16). -->
<script setup lang="ts">
import type { DraftChoices } from '../../../../composables/useDraftLines'
import type { DraftBody, SavedLine } from '../../../../composables/useInvoiceDraft'
import type { InvoiceShown } from '../../../../composables/useInvoiceText'

interface InvoiceView {
  invoice: {
    id: string
    kind: 'invoice' | 'credit_note'
    number: string | null
    state: string
    label: InvoiceShown
    overdueDays: number
    version: number
    currency: string
    partyModule: string | null
    partyId: string | null
    billToName: string
    billToAddress: string
    billToEmail: string | null
    taxNumber: string
    sellerTaxNumber: string | null
    reference: string
    issueOn: string | null
    dueOn: string | null
    suppliedOn: string | null
    netMinor: number
    taxMinor: number
    totalMinor: number
    allocatedMinor: number
    notes: string
    internalNote: string
    remindersOn: boolean
  }
  lines: (SavedLine & { id: string, netMinor: number, taxMinor: number, taxRateBp: number })[]
  allocations: { id: string, kind: 'payment' | 'credit' | 'write_off' | 'reversal', amountMinor: number, onDate: string, createdAt: number }[]
  choices: DraftChoices | null
  paymentAccounts: { id: string, label: string }[]
  pdfUrl: string | null
  sends: { id: string, step: 'sent' | 'before-due' | 'overdue-1' | 'overdue-2' | 'manual', at: number }[]
  canSend: boolean
  canEdit: boolean
  canAmend: boolean
  canDelete: boolean
  canIssue: boolean
  canRecordPayment: boolean
  canCredit: boolean
  canWriteOff: boolean
  creditableMinor: number
  creditNotes: { id: string, number: string, totalMinor: number, issueOn: string }[]
  credits: { id: string, number: string } | null
  giveBack: {
    leftMinor: number
    cards: { partId: string, refundableMinor: number, at: number }[]
    methods: ('bank-transfer' | 'cheque' | 'theatre-card' | 'petty-cash' | 'parent-body')[]
    payee: { held: boolean, initial: string | null, lastDigits: string | null } | null
  } | null
}

const route = useRoute()
const id = computed(() => String(route.params.id))
const { t } = useT()
const { $api } = useNuxtApp()
const { day, dateTime } = useDates()
const toast = useToast()
const { confirm } = useConfirm()
const { toRefusal } = useRefusal()
const text = useInvoiceText()
const { data, status, error, refresh } = await useAPI<InvoiceView>(() => `/api/invoicing/invoices/${id.value}`, { key: `invoicing:invoice:${id.value}` })
const invoice = computed(() => data.value?.invoice)
const { currency: theatreCurrency } = await useMoney()
const money = (minor: number) => text.money(minor, invoice.value?.currency ?? theatreCurrency.value)
const title = computed(() => invoice.value?.kind === 'credit_note'
  ? t('invoicing.screens.credit.numbered', { number: invoice.value.number ?? '' })
  : invoice.value?.number
    ? t('invoicing.screens.invoices.numbered', { number: invoice.value.number, name: invoice.value.billToName })
    : t('invoicing.screens.invoices.draft-title', { name: invoice.value?.billToName || t('invoicing.screens.invoices.untitled') }))
const editing = computed(() => !!data.value?.canEdit && !!data.value.choices)
const saved = computed(() => data.value ? { invoice: data.value.invoice, lines: data.value.lines } : undefined)
const owed = computed(() => invoice.value ? invoice.value.totalMinor - invoice.value.allocatedMinor : 0)
const issuing = ref(false)
const paying = ref(false)
const crediting = ref(false)
const writingOff = ref(false)
const amending = ref(false)
const givingBack = ref(false)
// The list's row menu sends ?then= to open the payment or credit note dialog once the invoice is here.
function openAsked() {
  const then = route.query.then
  if (!data.value || !then) return
  paying.value = then === 'payment' && data.value.canRecordPayment
  crediting.value = then === 'credit' && data.value.canCredit
  void navigateTo({ query: {} }, { replace: true })
}
onMounted(openAsked)
watch(data, openAsked)
const back = computed(() => data.value?.giveBack?.leftMinor ? data.value.giveBack : null)
const card = computed(() => back.value?.cards[0] ?? null)

async function refundCard() {
  const amount = Math.min(back.value!.leftMinor, card.value!.refundableMinor)
  if (!await confirm({ verb: t('invoicing.screens.give-back.refund'), thing: money(amount), consequence: t('invoicing.screens.give-back.refund-consequence') })) return
  try {
    const asked = await $api<{ state: 'requested' | 'approved' }>(`/api/invoicing/invoices/${id.value}/refund`, { method: 'POST', headers: { 'idempotency-key': crypto.randomUUID() }, body: { partId: card.value!.partId, amountMinor: amount } })
    await done(t(`invoicing.screens.give-back.refund-${asked.state}`))
  }
  catch (e) {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
  }
}

async function save(body: DraftBody) {
  await $api(`/api/invoicing/invoices/${id.value}`, { method: 'PUT', body: { ...body, version: invoice.value!.version } })
  toast.add({ title: t('invoicing.screens.draft.saved'), color: 'success' })
  await refresh()
}
async function remove() {
  if (!await confirm({ verb: t('invoicing.screens.draft.delete'), thing: title.value, consequence: t('invoicing.screens.draft.delete-consequence') })) return
  try {
    await $api(`/api/invoicing/invoices/${id.value}`, { method: 'DELETE', body: { version: invoice.value!.version } })
    await navigateTo('/console/invoicing/invoices')
  }
  catch (e) {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
  }
}
async function issued(number: string) {
  toast.add({ title: t('invoicing.screens.issue.done', { number }), color: 'success' })
  await refresh()
}
async function send() {
  try {
    const done = await $api<{ step: string }>(`/api/invoicing/invoices/${id.value}/send`, { method: 'POST' })
    toast.add({ title: t(done.step === 'sent' ? 'invoicing.screens.send.sent' : 'invoicing.screens.send.reminded', { email: invoice.value?.billToEmail ?? '' }), color: 'success' })
    await refresh()
  }
  catch (e) {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
  }
}
async function done(title: string) {
  toast.add({ title, color: 'success' })
  await refresh()
}

const actions = computed(() => [
  ...(data.value?.canIssue ? [{ label: t('invoicing.screens.issue.title'), icon: 'i-lucide-send', onSelect: () => { issuing.value = true } }] : []),
  ...(data.value?.canRecordPayment ? [{ label: t('invoicing.screens.payment.title'), icon: 'i-lucide-banknote', onSelect: () => { paying.value = true } }] : []),
  ...(data.value?.canCredit ? [{ label: t('invoicing.screens.credit.title'), icon: 'i-lucide-receipt', onSelect: () => { crediting.value = true } }] : []),
  ...(card.value ? [{ label: t('invoicing.screens.give-back.refund'), icon: 'i-lucide-credit-card', onSelect: refundCard }] : []),
  ...(back.value?.methods.length ? [{ label: t('invoicing.screens.give-back.title'), icon: 'i-lucide-banknote', onSelect: () => { givingBack.value = true } }] : []),
])
const everSent = computed(() => !!data.value?.sends.some(s => s.step === 'sent'))
const menu = computed(() => [
  ...(data.value?.canDelete ? [{ label: t('invoicing.screens.draft.delete'), icon: 'i-lucide-trash-2', onSelect: remove }] : []),
  ...(data.value?.canAmend ? [{ label: t('invoicing.screens.amend.title'), icon: 'i-lucide-pencil', onSelect: () => { amending.value = true } }] : []),
  ...(data.value?.canWriteOff ? [{ label: t('invoicing.screens.write-off.title'), icon: 'i-lucide-circle-slash', onSelect: () => { writingOff.value = true } }] : []),
  ...(data.value?.pdfUrl ? [{ label: t('invoicing.screens.invoices.pdf'), icon: 'i-lucide-file-down', to: data.value.pdfUrl, external: true, target: '_blank' }] : []),
  ...(data.value?.canSend && (!everSent.value || invoice.value?.state === 'open') ? [{ label: t(everSent.value ? 'invoicing.screens.send.remind' : 'invoicing.screens.send.send'), icon: 'i-lucide-mail', onSelect: send }] : []),
])
const facts = computed(() => {
  const i = invoice.value
  if (!i) return []
  return [
    { label: t('invoicing.screens.invoices.state'), value: text.overdue(i.overdueDays) ?? text.state(i.label).label },
    { label: t('invoicing.screens.invoices.total'), value: money(i.totalMinor) },
    ...(i.state === 'open' ? [{ label: t(i.kind === 'credit_note' ? 'invoicing.screens.credit.to-give-back' : 'invoicing.screens.invoices.owed-label'), value: money(owed.value) }] : []),
    ...(i.issueOn ? [{ label: t('invoicing.screens.invoices.issued-on'), value: day(i.issueOn) }] : []),
    ...(i.dueOn ? [{ label: t('invoicing.screens.invoices.due-on'), value: day(i.dueOn) }] : []),
    ...(i.kind === 'invoice' && i.state === 'open' && !i.remindersOn ? [{ label: t('invoicing.screens.invoices.reminders'), value: t('invoicing.screens.invoices.reminders-off') }] : []),
  ]
})
const lineDescription = (l: InvoiceView['lines'][number]) => [
  t('invoicing.screens.invoices.line-sum', { quantity: l.quantityMilli / 1000, price: money(l.unitMinor) }), // not-policy: thousandths
  l.taxMinor ? t('invoicing.screens.invoices.line-vat', { amount: money(l.taxMinor) }) : null,
].filter(Boolean).join(' · ')
</script>

<template>
  <PageFrame
    :title="title"
    :trail="[{ label: t('invoicing.navigation.invoices.label'), to: '/console/invoicing/invoices' }]"
    width="reading"
  >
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
      <InvoicingDraftEditor
        v-if="data && editing"
        :choices="data.choices!"
        :saved="saved"
        :currency="data.invoice.currency"
        :save-label="t('invoicing.screens.draft.save')"
        :submit="save"
      />
      <div
        v-else-if="data"
        class="space-y-6"
      >
        <FactStrip :facts="facts" />
        <PageSection :title="t('invoicing.screens.invoices.to')">
          <p class="whitespace-pre-line text-sm">
            {{ [data.invoice.billToName, data.invoice.billToAddress, data.invoice.billToEmail].filter(Boolean).join('\n') }}
          </p>
          <p
            v-if="data.invoice.reference"
            class="mt-2 text-sm text-muted"
          >
            {{ t('invoicing.screens.invoices.their-reference', { reference: data.invoice.reference }) }}
          </p>
        </PageSection>
        <PageSection :title="t('invoicing.screens.draft.lines')">
          <RecordList :label="t('invoicing.screens.draft.lines')">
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
        </PageSection>
        <InvoicingCreditNotes
          :notes="data.creditNotes"
          :credits="data.credits"
          :currency="data.invoice.currency"
        />
        <PageSection
          v-if="data.allocations.length"
          :title="t('invoicing.screens.invoices.payments')"
        >
          <RecordList :label="t('invoicing.screens.invoices.payments')">
            <RecordListItem
              v-for="a in data.allocations"
              :key="a.id"
              :icon="a.kind === 'reversal' ? 'i-lucide-undo-2' : 'i-lucide-banknote'"
              :name="t(`invoicing.screens.invoices.allocation.${a.kind}`)"
              :description="day(a.onDate)"
            >
              <span class="text-sm tabular-nums">{{ money(a.amountMinor) }}</span>
            </RecordListItem>
          </RecordList>
        </PageSection>
        <PageSection
          v-if="data.sends.length"
          :title="t('invoicing.screens.send.log')"
        >
          <RecordList :label="t('invoicing.screens.send.log')">
            <RecordListItem
              v-for="s in data.sends"
              :key="s.id"
              icon="i-lucide-mail"
              :name="t(`invoicing.screens.send.steps.${s.step}`)"
              :description="dateTime(s.at)"
            />
          </RecordList>
        </PageSection>
        <PageSection
          v-if="data.invoice.notes || data.invoice.internalNote"
          :title="t('invoicing.screens.draft.notes-group')"
        >
          <p
            v-if="data.invoice.notes"
            class="whitespace-pre-line text-sm"
          >
            {{ data.invoice.notes }}
          </p>
          <p
            v-if="data.invoice.internalNote"
            class="mt-2 whitespace-pre-line text-sm text-muted"
          >
            {{ t('invoicing.screens.invoices.internal', { note: data.invoice.internalNote }) }}
          </p>
        </PageSection>
      </div>
    </DataBoundary>
    <InvoicingIssueDialog
      v-if="invoice"
      v-model:open="issuing"
      :invoice-id="invoice.id"
      :version="invoice.version"
      :total-minor="invoice.totalMinor"
      :currency="invoice.currency"
      :email="invoice.billToEmail"
      @issued="issued"
    />
    <InvoicingPaymentDialog
      v-if="invoice && data"
      v-model:open="paying"
      :invoice-id="invoice.id"
      :outstanding-minor="owed"
      :currency="invoice.currency"
      :accounts="data.paymentAccounts"
      @recorded="done(t('invoicing.screens.payment.done'))"
    />
    <InvoicingCreditDialog
      v-if="invoice && data?.canCredit"
      v-model:open="crediting"
      :invoice-id="invoice.id"
      :lines="data.lines"
      :creditable-minor="data.creditableMinor"
      :currency="invoice.currency"
      @credited="made => done(t('invoicing.screens.credit.done', { number: made.number }))"
    />
    <InvoicingBillPaymentDialog
      v-if="invoice && back?.methods.length"
      v-model:open="givingBack"
      :path="`/api/invoicing/invoices/${invoice.id}/give-back`"
      :help="t('invoicing.screens.give-back.help', { name: invoice.billToName, amount: money(back.leftMinor) })"
      :owed-minor="back.leftMinor"
      :currency="invoice.currency"
      :methods="back.methods"
      :payee="back.payee"
      @recorded="done(t('invoicing.screens.give-back.done'))"
    />
    <InvoicingAmendDialog
      v-if="invoice && data?.canAmend"
      v-model:open="amending"
      :invoice-id="invoice.id"
      :version="invoice.version"
      :kind="invoice.kind"
      :bill-to-email="invoice.billToEmail"
      :internal-note="invoice.internalNote"
      :reminders-on="invoice.remindersOn"
      @saved="done(t('invoicing.screens.amend.done'))"
    />
    <InvoicingWriteOffDialog
      v-if="invoice && data?.canWriteOff"
      v-model:open="writingOff"
      :invoice-id="invoice.id"
      :outstanding-minor="owed"
      :currency="invoice.currency"
      @written="done(t('invoicing.screens.write-off.done'))"
    />
  </PageFrame>
</template>
