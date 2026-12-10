// Invoices and exports (third round, spec 9). Exports (IE-01 to IE-06): profiles that map Finance's
// accounts to another set of books' codes, the students' union return, and every file taken. Invoices
// out (IE-07 to IE-09, IE-13, IE-14, IE-31): series, drafts, issue and payments received. Bills follow.
import { ability, code, defineAbilities, defineModule, defineRecords, defineSettingRules, defineSettings, event, job, point, setting, task } from '#kit'
import { z } from 'zod'
import { tables } from './server/db/schema'

const change = 'invoicing.settings.manage'

export default defineModule({
  id: 'invoicing',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  switchable: true,
  requires: ['finance', 'payments'],
  // Raises invoices for agreed sponsorships (IE-26) and documents for approved settlements (IE-25).
  uses: ['fundraising', 'companies'],

  settings: defineSettings('invoicing', {
    // What the Exports screen opens on.
    'exports.default-profile': setting.reference({ record: 'invoicing.export-profile', change, audience: 'staff' }),
    // The profile made when the module is first switched on: the students' union preset makes the union's.
    'exports.keep-files-for': setting.duration({ default: '400d', min: '30d', max: '3653d', change, audience: 'staff' }),
    'exports.starter': setting.choice({ default: 'journal', options: ['journal', 'union'], change, audience: 'staff' }),
    // Days from issue to due, where the party has none of its own.
    'terms.days': setting.integer({ default: 30, min: 0, max: 120, change, audience: 'staff' }),
    // How far before today an issue date may be set (I-08).
    'issue.backdate-limit': setting.duration({ default: '30d', min: '0d', max: '365d', change, audience: 'staff' }),
    // An invoice above this needs someone other than its creator to issue it (I-09); unset, anyone may.
    'issue.second-person-over': setting.money({ unset: true, min: 100, max: 100000000, change, audience: 'staff' }),
    // Printed on every invoice for a bank transfer. Not a secret.
    'pay.bank-details': setting.text({ unset: true, maxLength: 400, multiline: true, change, audience: 'staff' }),
    // How long the link on an invoice and its reminders works; a send after it lapses makes a new one.
    'pay.link-valid-for': setting.duration({ default: '180d', min: '30d', max: '730d', change, audience: 'staff' }),
    // IE-12: the invoice page takes a card through Payments' online provider. Off by default, even with one set up.
    'pay.online': setting.boolean({ default: false, change, audience: 'staff' }),
    // Off stops every scheduled reminder; one sent by hand still goes.
    'reminders.enabled': setting.boolean({ default: true, change, audience: 'staff' }),
    // Before the due date; nothing before it when 0d.
    'reminders.before-due': setting.duration({ default: '3d', min: '0d', max: '30d', change, audience: 'staff' }),
    'reminders.first-after': setting.duration({ default: '7d', min: '1d', max: '60d', change, audience: 'staff' }),
    'reminders.second-after': setting.duration({ default: '21d', min: '1d', max: '120d', change, audience: 'staff' }),
    // The theatre's local time the day's reminders go from.
    'reminders.send-at': setting.time({ default: '10:00', min: '07:00', max: '20:00', change, audience: 'staff' }),
    // How long past its due date an invoice must be before it may be written off (I-26).
    'write-off.min-overdue': setting.duration({ default: '90d', min: '0d', max: '730d', change, audience: 'staff' }),
    // How long an issued invoice keeps its party's details after the end of its finance year.
    'records.keep-for': setting.duration({ default: '2192d', min: '2192d', max: '3653d', change, audience: 'staff', onChange: 'confirm' }),
  }),

  settingRules: defineSettingRules('invoicing', [{ id: 'second-after-first', check: s => (s['reminders.second-after'] as number) > (s['reminders.first-after'] as number) }]),

  records: defineRecords('invoicing', {
    'export-profile': { table: 'invoicing_export_profiles' },
    'export-schedule': { table: 'invoicing_export_schedules' },
    'invoice': { table: 'invoicing_invoices' },
    'party': { table: 'invoicing_parties' },
    'series': { table: 'invoicing_series' },
  }),
  abilities: defineAbilities('invoicing', {
    // Reads the whole ledger, so routes also check finance.ledger.view; every read is audited.
    'export.take': ability({ risk: 'privileged', fresh: false, audit: 'read' }),
    'export.manage': ability({ on: 'invoicing.export-profile', risk: 'privileged', implies: ['export.take'] }),
    'settings.manage': ability({ risk: 'privileged' }),
    // Invoices and credit notes out and who owes what; every read is audited, as bill-to details are personal.
    'invoice.view': ability({ on: 'invoicing.invoice', fresh: false, audit: 'read' }),
    'invoice.draft': ability({ implies: ['invoice.view'] }),
    // Numbers, posts and sends; above issue.second-person-over, never one's own draft (I-09).
    'invoice.issue': ability({ on: 'invoicing.invoice', risk: 'privileged', implies: ['invoice.draft'] }),
    // A bank transfer or cheque received, through Payments' office channel (I-21).
    'payment.record': ability({ on: 'invoicing.invoice', risk: 'privileged', implies: ['invoice.view'] }),
    // Bills in: whoever logs one sees bills; approving is never one's own, an Owner included (I-10, R3-17).
    'bill.view': ability({ on: 'invoicing.invoice', fresh: false, audit: 'read' }),
    'bill.log': ability({ implies: ['bill.view'] }),
    // A credit note against an invoice or bill; never on one the actor issued, an Owner included (I-27, R3-17).
    'invoice.credit': ability({ on: 'invoicing.invoice', risk: 'privileged', implies: ['invoice.view'] }),
    // Writes off what is outstanding; never by whoever issued it, an Owner included (I-26).
    'invoice.write-off': ability({ on: 'invoicing.invoice', risk: 'privileged', implies: ['invoice.view'] }),
    'bill.approve': ability({ on: 'invoicing.invoice', risk: 'privileged', implies: ['bill.view'] }),
    // Records that bad debt relief on a written-off VAT invoice was claimed, so the report lists it once (I-45).
    'vat.claim': ability({ on: 'invoicing.invoice', risk: 'privileged', implies: ['invoice.view'] }),
  }),

  tables,

  points: {
    // A bill line charged to a budget line (IE-24): the picker's lines, a check that warns and the
    // fulfilling of a spending request on approval. Budgets answers it.
    'invoicing.cost-coding': point({ kind: 'code', contract: 'cost-coding' }),
    // I-19, I-36 to I-39: another module's record raised as an invoice, posted to its own accounts.
    'invoicing.line-owner': point({ kind: 'code', contract: 'line-owner' }),
    // Who an invoice is made out to, for a party another module keeps.
    'invoicing.counterparty': point({ kind: 'code', contract: 'counterparty' }),
  },

  events: {
    announces: {
      'invoicing.export.taken': event({ version: 1, payload: z.object({ runId: z.string(), profileId: z.string() }), internal: false }),
      // I-39: the issued, paid and credited events carry the source record for its owner's listener.
      'invoicing.invoice.issued': event({ version: 1, payload: z.object({ invoiceId: z.string(), kind: z.enum(['invoice', 'credit_note']), totalMinor: z.number().int(), sourceModule: code().nullable().optional(), sourceType: code().nullable().optional(), sourceId: z.string().nullable().optional() }), internal: false }),
      // Nothing left outstanding (I-23), carrying the source record so an owner can update its own.
      'invoicing.invoice.credited': event({ version: 1, payload: z.object({ invoiceId: z.string(), creditNoteId: z.string(), amountMinor: z.number().int(), inFull: z.boolean().optional(), sourceModule: code().nullable(), sourceType: code().nullable(), sourceId: z.string().nullable() }), internal: false }),
      'invoicing.invoice.written-off': event({ version: 1, payload: z.object({ invoiceId: z.string(), amountMinor: z.number().int() }), internal: false }),
      'invoicing.bill.approved': event({ version: 1, payload: z.object({ invoiceId: z.string(), totalMinor: z.number().int() }), internal: false }),
      'invoicing.invoice.paid': event({ version: 1, payload: z.object({ invoiceId: z.string(), sourceModule: code().nullable(), sourceType: code().nullable(), sourceId: z.string().nullable() }), internal: false }),
    },
    // I-19: a sponsorship agreed with an amount, or a settlement approved, is drafted from its owner's lines.
    listens: { 'core.module.enabled': 'starter-profile', 'fundraising.sponsorship.agreed': 'raise-sponsorship', 'companies.settlement.approved': 'raise-settlement', 'companies.settlement.withdrawn': 'withdraw-settlement' },
  },

  jobs: {
    // After issue: the PDF from the frozen row, then the email when it was asked for (I-16, I-17).
    'invoicing.after-issue': job({ payload: z.object({ invoiceId: z.string(), send: z.boolean(), byId: z.string().nullable() }), retries: 8 }),
  },
  tasks: {
    // Each open invoice's reminders before and after it falls due, once the day's sending time passes (I-31).
    'invoicing.send-reminders': task({ every: '1h' }),
    // Each scheduled export whose slot has come, once its range may go (IE-30, E-12).
    'invoicing.send-export-schedules': task({ every: '1h' }),
    // Issued invoices and bills past invoicing.records.keep-for lose their party's details (part 2, Erasure).
    'invoicing.sweep-records': task({ dailyAt: '04:20' }),
  },

  contributes: {
    // IE-29: a party's standing terms live on its own page, never on a second screen.
    'core.record-tab': [
      { id: 'invoicing.company', record: 'companies.company', ability: 'invoicing.invoice.view', component: 'InvoicingCompanyTab', order: 60 },
      { id: 'invoicing.account', record: 'core.account', ability: 'invoicing.invoice.view', component: 'InvoicingAccountTab', order: 60 },
    ],
    // Made when the module is switched on, for the invoices and bills that follow (part 2).
    'finance.system-account': [
      { id: 'receivable', name: 'Debtors', kind: 'asset' },
      { id: 'payable', name: 'Creditors', kind: 'liability' },
      { id: 'bad-debts', name: 'Bad debts', kind: 'expense' },
      { id: 'other-income', name: 'Other income', kind: 'income' },
      { id: 'general-expenses', name: 'General expenses', kind: 'expense' },
    ],
    // I-40: the receivable and payable agree with what is outstanding; and no profile leaves an account with entries uncoded.
    'core.health-check': [{ id: 'invoicing.ledger-agrees', file: 'ledger-agrees' }, { id: 'invoicing.unmapped-accounts', file: 'unmapped-accounts' }],
    // Figures for Reports (spec 05): owed and overdue as a level, invoiced net of VAT as a sum.
    'core.measure': ['outstanding', 'overdue', 'invoiced'].map(file => ({ id: `invoicing.${file}`, file })),
    // A person party's row and invoices follow the account on merge (part 2).
    'core.merge-handler': [{ id: 'invoicing.parties', file: 'parties' }],
    // A person's draft invoices go when they are erased (spec 05).
    'core.erasure-handler': [{ id: 'invoicing', file: 'invoicing' }],
    // The command palette's searches (spec 05).
    'core.search-source': [
      { id: 'invoicing.invoices', record: 'invoicing.invoice', ability: 'invoicing.invoice.view', route: '/api/invoicing/search/invoices', shells: ['console'] },
      { id: 'invoicing.bills', record: 'invoicing.invoice', ability: 'invoicing.bill.view', route: '/api/invoicing/search/bills', shells: ['console'] },
    ],
    'core.record-resolver': [{ id: 'invoicing.export-profile', file: 'export-profile' }, { id: 'invoicing.invoice', file: 'invoice' }, { id: 'invoicing.series', file: 'series' }],
    // Money received against an invoice: the receivable is credited and the payment allocated (I-20, I-21).
    'payments.settlement': [{ id: 'invoicing' }],
    // FIN-07: invoices and bills count by their own tax point, not their postings' dates (I-46).
    'finance.vat-figures': [{ id: 'invoicing' }],
    // Money paid out for a bill: Creditors debited and the payment allocated (IE-22, IE-23).
    'payments.disbursement': [{ id: 'invoicing' }],
    // The PDF of an issued invoice, made by the server and read by whoever may see the invoice.
    'core.file-slot': [
      { id: 'invoicing.invoice-pdf', owner: 'invoicing.invoice', ability: 'invoicing.invoice.view', accepts: ['pdf' as const], limit: 'core.files.document-limit', access: 'record' as const, textClass: 'personal' as const, clean: false, source: 'server' as const },
      // The supplier's own invoice, uploaded with the bill and required before it is submitted (I-11).
      { id: 'invoicing.bill-file', owner: 'invoicing.invoice', ability: 'invoicing.bill.log', accepts: ['pdf' as const, 'png' as const, 'jpeg' as const], limit: 'core.files.document-limit', access: 'record' as const, textClass: 'personal' as const, clean: true, source: 'upload' as const },
      // A scheduled export's kept file, which its email links to; read only by whoever may take exports (E-13).
      { id: 'invoicing.export-file', owner: 'invoicing.export-profile', ability: 'invoicing.export.take', accepts: ['csv' as const], limit: 'core.files.document-limit', access: 'record' as const, textClass: 'internal' as const, clean: false, source: 'server' as const },
    ],
    'core.file-access': [{ id: 'invoicing.invoice', file: 'invoice' }, { id: 'invoicing.export-profile', file: 'export-profile' }],
    'core.notification-type': [{
      id: 'invoicing.invoice',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      // The link opens the invoice without signing in, so it is sealed.
      variables: { number: 'text' as const, amount: 'text' as const, due: 'text' as const, link: 'sealed' as const },
      wording: {
        'en-GB': {
          subject: 'Invoice {{ number }} from {{ theatre }}',
          body: 'Please find invoice **{{ number }}** from {{ theatre }} for **{{ amount }}**, due by {{ due }}.\n\n[See the invoice and how to pay]({{ link }})\n\nYou can download a PDF copy from the same page.',
        },
      },
    }, {
      id: 'invoicing.reminder',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      variables: { number: 'text' as const, amount: 'text' as const, due: 'text' as const, link: 'sealed' as const },
      wording: {
        'en-GB': {
          subject: 'Reminder: invoice {{ number }} from {{ theatre }}',
          body: 'This is a reminder that **{{ amount }}** is still to pay on invoice **{{ number }}** from {{ theatre }}, due by {{ due }}.\n\n[See the invoice and how to pay]({{ link }})\n\nIf you have paid in the last few days, thank you, and please ignore this message.',
        },
      },
    }, {
      // A scheduled export taken, to the office it goes to: a link to the kept file, never the file (E-13).
      id: 'invoicing.export-scheduled',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const],
      variables: { profile: 'text' as const, from: 'text' as const, to: 'text' as const, link: 'text' as const },
      wording: {
        'en-GB': {
          subject: '{{ profile }} export from {{ theatre }}, {{ from }} to {{ to }}',
          body: 'The **{{ profile }}** export from {{ theatre }} for {{ from }} to {{ to }} is ready.\n\n[Download the file]({{ link }})\n\nThe link asks you to sign in, and only someone who may take exports can download it.',
        },
      },
    }, {
      // A bill submitted for approval, to everyone who may approve it but whoever logged it (IE-20).
      id: 'invoicing.bill-waiting',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { supplier: 'text' as const, amount: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'A bill from {{ supplier }} is waiting for approval',
          body: 'A bill from **{{ supplier }}** for **{{ amount }}** has been submitted and is waiting for someone to approve it or send it back.',
        },
      },
    }],
    'core.vocabulary': [{
      id: 'invoicing.write-off-reason',
      label: 'Reasons for writing off a debt',
      terms: [
        { slug: 'customer-gone', label: 'Customer gone' },
        { slug: 'disputed', label: 'Disputed and settled' },
        { slug: 'too-small', label: 'Too small to chase' },
        { slug: 'other', label: 'Other' },
      ],
    }],
    'core.navigation-area': [{ id: 'invoicing.invoicing', group: 'money', icon: 'i-lucide-receipt-text', order: 60 }],
    'core.navigation': [
      { id: 'invoicing.invoices', menu: 'console', group: 'money', section: 'everyday', area: 'invoicing.invoicing', to: '/console/invoicing/invoices', icon: 'i-lucide-receipt-text', ability: 'invoicing.invoice.view', order: 88 },
      { id: 'invoicing.bills', menu: 'console', group: 'money', section: 'everyday', area: 'invoicing.invoicing', to: '/console/invoicing/bills', icon: 'i-lucide-file-input', ability: 'invoicing.bill.view', order: 89 },
      { id: 'invoicing.owed', menu: 'console', group: 'money', section: 'everyday', area: 'invoicing.invoicing', to: '/console/invoicing/owed', icon: 'i-lucide-hourglass', ability: 'invoicing.invoice.view', order: 90 },
      { id: 'invoicing.vat', menu: 'console', group: 'money', section: 'everyday', area: 'invoicing.invoicing', to: '/console/invoicing/vat', icon: 'i-lucide-percent', ability: 'invoicing.invoice.view', order: 92 },
      { id: 'invoicing.series', menu: 'admin', group: 'modules', to: '/admin/modules/invoicing/series', icon: 'i-lucide-list-ordered', ability: 'invoicing.settings.manage', order: 31 },
      { id: 'invoicing.exports', menu: 'console', group: 'money', section: 'everyday', area: 'invoicing.invoicing', to: '/console/invoicing/exports', icon: 'i-lucide-file-spreadsheet', ability: 'invoicing.export.take', order: 91 },
      { id: 'invoicing.export-profiles', menu: 'admin', group: 'modules', to: '/admin/modules/invoicing/exports', icon: 'i-lucide-file-cog', ability: 'invoicing.export.manage', order: 30 },
    ],
  },

  presets: {
    'student-society': { on: true, settings: { 'invoicing.exports.starter': 'union' } },
  },
})
