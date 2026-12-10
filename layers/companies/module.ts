// Companies (third round, spec 3; docs/specs/companies): visiting companies, acts and hirers, from a
// first enquiry to a settled account. The gate declares the module whole (CO-01); the routes, the fact
// and the moves so far are companies, contacts and engagements. Later slices add to this file.
import { z } from 'zod'
import { ability, defineAbilities, defineFacts, defineModule, defineRecords, defineSettings, event, factDecl, point, setting, task } from '#kit'
import { tables } from './server/db/schema'
import { compArrangements } from './server/db/comps'
import { ENGAGEMENT_STATES } from './shared/companies'

const change = 'companies.settings.manage'
const engagementMoved = z.object({ engagementId: z.string(), from: z.enum(ENGAGEMENT_STATES).nullable(), to: z.enum(ENGAGEMENT_STATES) })

export default defineModule({
  id: 'companies',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  switchable: true,
  requires: ['finance', 'payments'],
  uses: ['forms', 'budgets', 'festival', 'programme-planning', 'invoicing', 'spaces'],

  // Part 6. Every number is a proposed default for the workshops (part 9, Q6).
  settings: defineSettings('companies', {
    'agreements.required': setting.boolean({ default: false, change, audience: 'staff' }),
    'agreements.default-clauses': setting.text({ unset: true, maxLength: 20000, multiline: true, change, audience: 'staff' }),
    'guests.default-places': setting.integer({ default: 2, min: 0, max: 50, change, audience: 'staff' }),
    'guests.names-due': setting.duration({ default: '24h', min: '1h', max: '14d', change, audience: 'signed-in' }),
    'guests.remind-before': setting.duration({ default: '48h', min: '0m', max: '14d', change, audience: 'staff' }),
    'guests.keep-unnamed': setting.boolean({ default: false, change, audience: 'staff' }),
    'settlements.due-within': setting.duration({ default: '14d', min: '1d', max: '90d', change, audience: 'signed-in' }),
    'settlements.approve-without-agreement': setting.duration({ default: '14d', min: '1d', max: '60d', change, audience: 'signed-in' }),
    'contacts.keep-for': setting.duration({ default: '730d', min: '90d', max: '2190d', change, audience: 'staff', onChange: 'confirm' }),
    'people.keep-for': setting.duration({ default: '90d', min: '7d', max: '730d', change, audience: 'staff' }),
    'merges.undo-for': setting.duration({ default: '30d', min: '1d', max: '90d', change, audience: 'staff' }),
    // Part 13 (CT3, CT10): a new complimentary tickets arrangement's allowance, and when its end is flagged.
    'comps.default-places': setting.integer({ default: 2, min: 0, max: 50, change, audience: 'staff' }),
    'comps.remind-before': setting.duration({ default: '30d', min: '1d', max: '90d', change, audience: 'staff' }),
  }),

  records: defineRecords('companies', {
    company: { table: 'companies_companies' },
    contact: { table: 'companies_contacts', parent: 'companies.company', owner: 'account_id' },
    engagement: { table: 'companies_engagements', parent: 'companies.company' },
    agreement: { table: 'companies_agreements', parent: 'companies.engagement', owner: 'created_by' },
    allocation: { table: 'companies_allocations', parent: 'companies.engagement' },
    settlement: { table: 'companies_settlements', parent: 'companies.engagement', owner: 'prepared_by' },
  }),

  // Part 6. Declared as the routes that need them land: the gate's, so far; part 6 lists all twenty.
  abilities: defineAbilities('companies', {
    'company.view': ability({ on: 'companies.company', audit: false }),
    'company.manage': ability({ on: 'companies.company', implies: ['company.view', 'core.account.find'] }),
    'company.merge': ability({ on: 'companies.company', risk: 'privileged', implies: ['company.manage'] }),
    'contact.manage': ability({ on: 'companies.company', implies: ['company.view'] }),
    'engagement.view': ability({ on: 'companies.engagement', implies: ['company.view'] }),
    'engagement.manage': ability({ on: 'companies.engagement', implies: ['engagement.view'] }),
    'allocation.manage': ability({ on: 'companies.engagement', implies: ['engagement.view'] }),
    'agreement.manage': ability({ on: 'companies.engagement', implies: ['engagement.view'] }),
    'agreement.record': ability({ on: 'companies.agreement', owner: 'refuses', implies: ['agreement.manage'] }),
    'agreement.answer': ability({ on: 'companies.engagement', implies: ['engagement.view-own'] }),
    'settlement.view': ability({ on: 'companies.engagement', implies: ['engagement.view'] }),
    'settlement.prepare': ability({ on: 'companies.engagement', implies: ['settlement.view'] }),
    'settlement.record-payment': ability({ on: 'companies.settlement', risk: 'privileged', implies: ['settlement.view'] }),
    'deposit.manage': ability({ on: 'companies.engagement', risk: 'privileged', implies: ['settlement.view'] }),
    'settlement.answer': ability({ on: 'companies.engagement', implies: ['engagement.view-own'] }),
    'settlement.approve': ability({ on: 'companies.settlement', risk: 'privileged', owner: 'refuses', implies: ['settlement.view'] }),
    'settings.manage': ability({ risk: 'privileged' }),
    'engagement.view-own': ability({ on: 'companies.engagement', audit: false }),
    'guest.name': ability({ on: 'companies.engagement', implies: ['engagement.view-own'] }),
    'people.manage-own': ability({ on: 'companies.engagement', implies: ['engagement.view-own'] }),
    // Part 13: setting up a company's complimentary tickets arrangement.
    'comps.manage': ability({ on: 'companies.company', implies: ['company.view'] }),
    // Part 13, CT4: held only through the fact companies.comps-contact.
    'comps.ask': ability({ on: 'companies.company' }),
  }),

  // Part 4, "Fact": read live from the contacts table, so ending a contact ends their access at once (CO-05).
  facts: defineFacts('companies', {
    'contact-of': factDecl({
      on: 'companies.engagement',
      defaults: ['companies.engagement.view-own', 'companies.guest.name', 'companies.people.manage-own', 'companies.agreement.answer', 'companies.settlement.answer'],
    }),
    // Part 13, CT4: a fact of its own, as new defaults on contact-of would never reach a site already running.
    'comps-contact': factDecl({ on: 'companies.company', defaults: ['companies.comps.ask'] }),
  }),

  tables: { ...tables, compArrangements },

  points: {
    // CO-51: the company an accepted entry's proposal named. Programme planning contributes it.
    'companies.entry-company': point({ kind: 'code', contract: 'entry-company' }),
    // BO-75: the selling module that issues a company's guests their tickets (part 4).
    'companies.guest-issuer': point({ kind: 'code', contract: 'guest-issuer' }),
    // Part 13: the selling module that issues complimentary tickets a company's contacts ask for.
    'companies.comp-issuer': point({ kind: 'code', contract: 'comp-issuer' }),
    // CO-14: the room bookings a hire is for. Spaces contributes it; with none, a hire stands on its calls (E3).
    'companies.hire-source': point({ kind: 'code', contract: 'hire-source' }),
    // BC-41: notes on a settlement from modules that fund a company, such as Budgets' awards.
    'companies.settlement-note': point({ kind: 'code', contract: 'settlement-note' }),
    // CO-44: what a company owes another module for an engagement, such as Inventory's kit hire, as settlement charges.
    'companies.settlement-charge': point({ kind: 'code', contract: 'settlement-charge' }),
    // A block of another module's own on an engagement's page, such as Festival's information (FE-26).
    'companies.engagement-panel': point({ kind: 'code', contract: 'engagement-panel' }),
  },

  tasks: {
    // E4 (CO-17): engagements whose last date has ended complete, with a draft settlement.
    'companies.complete-engagements': task({ dailyAt: '04:30' }),
    // L1, L5 (CO-29): the reminder about unnamed guest places, and closing them at the deadline.
    'companies.guest-deadlines': task({ every: '15m' }),
  },

  events: {
    announces: {
      'companies.company.merged': event({ version: 1, payload: z.object({ mergeId: z.string(), survivorId: z.string(), mergedId: z.string(), undone: z.boolean() }), internal: false }),
      'companies.contact.changed': event({ version: 1, payload: z.object({ companyId: z.string(), contactId: z.string() }), internal: true }),
      'companies.call.changed': event({ version: 1, payload: z.object({ engagementId: z.string(), callId: z.string() }), internal: false }),
      'companies.engagement.changed': event({ version: 1, payload: engagementMoved, internal: false }),
      'companies.settlement.approved': event({ version: 1, payload: z.object({ settlementId: z.string(), engagementId: z.string() }), internal: false }),
      // S10: an approved version superseded before its invoice or bill was issued; Invoicing deletes its draft.
      'companies.settlement.withdrawn': event({ version: 1, payload: z.object({ settlementId: z.string() }), internal: false }),
    },
    // CO-13, rule E2: an entry accepted on the programme board opens its engagement.
    listens: {
      'programme-planning.entry.accepted': 'entry-accepted',
      // S9, S10 (IE-25): what Invoices did with a settlement's invoice or bill.
      'invoicing.invoice.issued': 'settlement-invoice', 'invoicing.invoice.paid': 'settlement-invoice', 'invoicing.invoice.credited': 'settlement-invoice',
    },
  },

  contributes: {
    // PP-43, CO-53: an accepted entry under My entries links to its engagement.
    'programme-planning.entry-links': [{ id: 'companies.visit', file: 'visit' }],
    // IE-25: an approved settlement drafted as a bill or invoice, and a company as who it is made out to.
    'invoicing.line-owner': [{ id: 'companies' }],
    'invoicing.counterparty': [{ id: 'companies' }],
    // M2, M3 (CO-35): a hire deposit taken through Payments, held, and given back by a refund.
    'payments.settlement': [{ id: 'companies' }],
    // G7: erasing a private hirer anonymises the company standing for them.
    'core.erasure-handler': [{ id: 'companies.private-hirers', file: 'private-hirers' }],
    // G3: a linked production's company name says the company's renames overwrite it.
    'core.field-note': [{ id: 'companies.company-name', file: 'company-name' }],
    // CO-14: a room booking linked to a hire says so in Spaces, and warns before a confirmed one changes.
    'spaces.booking-link': [{ id: 'companies.hires', file: 'hires' }],
    // A space's calls on a festival venue-day sheet (Festival part 4).
    'festival.sheet-section': [{ id: 'companies.calls', file: 'calls' }],
    'core.navigation-area': [
      { id: 'companies.companies', group: 'programme', icon: 'i-lucide-building-2', order: 30 },
    ],
    'core.navigation': [
      { id: 'companies.mine', menu: 'account', group: 'theatre', to: '/account/companies', match: '/account/companies', icon: 'i-lucide-building-2', ability: 'signed-in', order: 38, count: 'companies.mine', hideEmpty: true },
      { id: 'companies.companies', menu: 'console', area: 'companies.companies', group: 'programme', section: 'everyday', to: '/console/companies', match: '/console/companies', icon: 'i-lucide-building-2', ability: 'companies.company.view', order: 30 },
      { id: 'companies.engagements', menu: 'console', area: 'companies.companies', group: 'programme', section: 'everyday', to: '/console/companies/engagements', match: '/console/companies/engagements', icon: 'i-lucide-handshake', ability: 'companies.engagement.view', order: 31 },
    ],
    // Part 2, "Ledger accounts": made locked when the module is switched on.
    'finance.system-account': [
      { id: 'company-share', name: 'Company shares', kind: 'expense' },
      { id: 'payable', name: 'Owed to companies', kind: 'liability' },
      { id: 'receivable', name: 'Owed by companies and hirers', kind: 'asset' },
      { id: 'hire-income', name: 'Hire income', kind: 'income' },
      { id: 'deposits-held', name: 'Hire deposits held', kind: 'liability' },
      { id: 'other-income', name: 'Other company income', kind: 'income' },
      { id: 'paid-out', name: 'Paid out to companies', kind: 'asset' },
    ],
    // CO-08: Your companies, on My account only for someone who acts for one.
    'core.account-section': [
      { id: 'companies.mine', target: 'account' as const, side: 'audience' as const, ability: 'signed-in', component: 'CompaniesMine', order: 38, to: '/account/companies', icon: 'i-lucide-building-2', count: 'companies.mine', hideEmpty: true },
    ],
    'core.count': [{ id: 'companies.mine', file: 'mine' }, { id: 'companies.comps-ending', file: 'comps-ending' }, { id: 'companies.waiting', file: 'waiting' }],
    // Part 5: "Waiting on companies" on the console home, absent while nothing waits.
    'core.home-card': [
      { id: 'companies.comps-ending', home: 'console', ability: 'companies.comps.manage', component: 'CompaniesCompsEndingCard', urgency: 'info', count: 'companies.comps-ending' },
      { id: 'companies.waiting', home: 'console', ability: 'companies.engagement.view', component: 'CompaniesWaitingHomeCard', urgency: 'today', count: 'companies.waiting' },
    ],
    // BC-39: Budgets asks who acts for a funding award's company.
    'budgets.award-company': [{ id: 'companies' }],
    // G2: a new contact is told who added them, for which company; one who has never signed in gets the claim link.
    'core.notification-type': [{
      id: 'companies.contact-added',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { company: 'text' as const, by: 'text' as const, link: 'text' as const },
      link: '/account/companies',
      wording: {
        'en-GB': {
          subject: 'You are now a contact for {{ company }}',
          body: '{{ by }} at {{ theatre }} has added you as a contact for **{{ company }}**.\n\nYou will see the company\'s dates, agreements, guest places and settlements under Your companies, and be asked when something needs you.\n\n[Open Your companies]({{ link }})',
        },
      },
    }, {
      id: 'companies.contact-added-claim',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      variables: { company: 'text' as const, by: 'text' as const, link: 'sealed' as const },
      wording: {
        'en-GB': {
          subject: 'You are now a contact for {{ company }}',
          body: '{{ by }} at {{ theatre }} has added you as a contact for **{{ company }}**.\n\nYou will see the company\'s dates, agreements, guest places and settlements under Your companies, and be asked when something needs you.\n\n[Open Your companies]({{ link }})\n\nThere is no password: the link signs you in, once, and works until you first sign in. After that, sign in with this email address.',
        },
      },
    }, {
      // A2: a version sent to the contacts set to receive agreements.
      id: 'companies.agreement-sent',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { company: 'text' as const, title: 'text' as const, version: 'text' as const },
      link: '/account/companies',
      wording: {
        'en-GB': {
          subject: 'An agreement for {{ title }} is waiting for your answer',
          body: '{{ theatre }} has sent **{{ company }}** the terms for **{{ title }}** (version {{ version }}).\n\nRead them and accept or decline them under Your companies. Nothing is settled until you answer.\n\n[Open Your companies]({{ link }})',
        },
      },
    }, {
      // S5: a proposed settlement for the contacts who receive settlements to agree or query.
      id: 'companies.settlement-proposed',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { title: 'text' as const, balance: 'text' as const, owed: 'text' as const },
      link: '/account/companies',
      wording: {
        'en-GB': {
          subject: 'The settlement for {{ title }} is ready to check',
          body: '{{ theatre }} has worked out the settlement for **{{ title }}**: {{ balance }} owed {{ owed }}.\n\nCheck the figures under Your companies, then agree them or ask a question. Nothing is paid until you answer.\n\n[Open Your companies]({{ link }})',
        },
      },
    }, {
      // L1 (CO-29): once, remind-before ahead of the deadline, for the contacts who receive guest places.
      id: 'companies.guests-due',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { title: 'text' as const, count: 'text' as const, when: 'text' as const },
      link: '/account/companies',
      wording: {
        'en-GB': {
          subject: 'Name your guests for {{ title }} by {{ when }}',
          body: '{{ theatre }} is keeping guest places for **{{ title }}**, and {{ count }} are not named yet.\n\nName your guests under Your companies by {{ when }}. Their tickets are emailed to them at once. Places still unnamed then go back to the box office.\n\n[Open Your companies]({{ link }})',
        },
      },
    }, {
      // D4: calls changed after confirmation, once for the changes of five minutes.
      id: 'companies.schedule-changed',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { title: 'text' as const },
      link: '/account/companies',
      wording: {
        'en-GB': {
          subject: 'The schedule for {{ title }} has changed',
          body: '{{ theatre }} has changed the get-in, technical or get-out times for **{{ title }}**.\n\nCheck the new times under Your companies before you plan your day.\n\n[Open Your companies]({{ link }})',
        },
      },
    }],
    // CO-15: a form's hire enquiry becomes an enquiry hire engagement.
    'forms.outcome-action': [{ id: 'companies.hire-enquiry', file: 'hire-enquiry' }],
    // Companies by name, for the palette and a company picker (spec 05).
    'core.search-source': [{ id: 'companies.companies', record: 'companies.company', ability: 'companies.company.view', route: '/api/companies/search', shells: ['console'] }],
    'core.record-resolver': [
      { id: 'companies.company', file: 'company' },
      { id: 'companies.engagement', file: 'engagement' },
      { id: 'companies.agreement', file: 'agreement' },
      { id: 'companies.settlement', file: 'settlement' },
    ],
  },

  presets: {
    'student-society': { on: false },
    'small-venue': { on: true, settings: { 'companies.agreements.required': true } },
    'amateur-company': { on: true },
  },
})
