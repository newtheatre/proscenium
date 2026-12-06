<!-- An issued invoice or credit note (wireframe S2): the figures, who it is to, its lines, the credit
     notes against it, what has been paid and when, the emails sent and its notes. -->
<script setup lang="ts">
import type { DraftChoices } from '../composables/useDraftLines'
import type { SavedLine } from '../composables/useInvoiceDraft'
import type { InvoiceShown } from '../composables/useInvoiceText'

export interface InvoiceView {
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
  canCopyLink: boolean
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

const props = defineProps<{ view: InvoiceView }>()
const { t } = useT()
const { day, dateTime } = useDates()
const text = useInvoiceText()
const money = (minor: number) => text.money(minor, props.view.invoice.currency)
const MILLI = 1000 // not-policy: quantities are held in thousandths

const facts = computed(() => {
  const i = props.view.invoice
  const overdue = i.kind === 'invoice' && i.overdueDays > 0
  return [
    { label: t('invoicing.screens.invoices.total'), value: money(i.totalMinor) },
    ...(i.state === 'open' ? [{ label: t(i.kind === 'credit_note' ? 'invoicing.screens.credit.to-give-back' : 'invoicing.screens.invoices.owed-label'), value: money(i.totalMinor - i.allocatedMinor), tone: overdue ? 'error' as const : undefined }] : []),
    ...(i.issueOn ? [{ label: t('invoicing.screens.invoices.issued-on'), value: day(i.issueOn) }] : []),
    ...(i.dueOn ? [{ label: t('invoicing.screens.invoices.due-on'), value: day(i.dueOn) }] : []),
    ...(i.kind === 'invoice' && i.state === 'open' && !i.remindersOn ? [{ label: t('invoicing.screens.invoices.reminders'), value: t('invoicing.screens.invoices.reminders-off') }] : []),
  ]
})
const lineDescription = (l: InvoiceView['lines'][number]) => [
  t('invoicing.screens.invoices.line-sum', { quantity: l.quantityMilli / MILLI, price: money(l.unitMinor) }),
  l.taxMinor ? t('invoicing.screens.invoices.line-vat', { amount: money(l.taxMinor) }) : null,
].filter(Boolean).join(' · ')
const sent = computed(() => props.view.sends.map(s => ({ date: dateTime(s.at), title: t(`invoicing.screens.send.steps.${s.step}`), icon: 'i-lucide-mail' })))
</script>

<template>
  <div class="space-y-6">
    <FactStrip :facts="facts" />
    <PageSection :title="t('invoicing.screens.invoices.to')">
      <p class="whitespace-pre-line text-sm">
        {{ [view.invoice.billToName, view.invoice.billToAddress, view.invoice.billToEmail].filter(Boolean).join('\n') }}
      </p>
      <p
        v-if="view.invoice.reference"
        class="mt-2 text-sm text-muted"
      >
        {{ t('invoicing.screens.invoices.their-reference', { reference: view.invoice.reference }) }}
      </p>
    </PageSection>
    <PageSection :title="t('invoicing.screens.draft.lines')">
      <RecordList
        :label="t('invoicing.screens.draft.lines')"
        flush
      >
        <RecordListItem
          v-for="l in view.lines"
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
      :notes="view.creditNotes"
      :credits="view.credits"
      :currency="view.invoice.currency"
    />
    <PageSection
      v-if="view.allocations.length"
      :title="t('invoicing.screens.invoices.payments')"
    >
      <RecordList
        :label="t('invoicing.screens.invoices.payments')"
        flush
      >
        <RecordListItem
          v-for="a in view.allocations"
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
      v-if="sent.length"
      :title="t('invoicing.screens.send.log')"
    >
      <UTimeline
        :items="sent"
        size="xs"
        :ui="{ date: 'text-muted' }"
      />
    </PageSection>
    <PageSection
      v-if="view.invoice.notes || view.invoice.internalNote"
      :title="t('invoicing.screens.draft.notes-group')"
    >
      <p
        v-if="view.invoice.notes"
        class="whitespace-pre-line text-sm"
      >
        {{ view.invoice.notes }}
      </p>
      <p
        v-if="view.invoice.internalNote"
        class="mt-2 whitespace-pre-line text-sm text-muted"
      >
        {{ t('invoicing.screens.invoices.internal', { note: view.invoice.internalNote }) }}
      </p>
    </PageSection>
  </div>
</template>
