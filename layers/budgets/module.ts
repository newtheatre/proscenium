// Budgets and claims (third round, spec 8). The plan first: categories mapped to expense accounts, and
// budgets for a production, a department and year, a season or a general purpose, approved by someone
// other than who proposed them, with spent read from Finance; spending requests, expense claims and
// funding awards to companies.
import { ability, defineAbilities, defineFacts, defineModule, defineRecords, defineSettingRules, defineSettings, event, factDecl, job, point, setting, task } from '#kit'
import { z } from 'zod'
import { tables } from './server/db/schema'

export default defineModule({
  id: 'budgets',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  switchable: true,
  requires: ['finance'],
  // Claims are paid through Payments' outgoing payments when it is on; without it they are paid outside the app.
  // Bills charge budget lines through Invoices' cost coding when it is on.
  // A production's licence fees become commitments on its budget when Productions is on (BC-18).
  uses: ['payments', 'invoicing', 'companies', 'productions'],

  records: defineRecords('budgets', {
    'budget': { table: 'budgets_budgets' },
    'line': { table: 'budgets_lines', parent: 'budgets.budget' },
    'category': { table: 'budgets_categories' },
    'request': { table: 'budgets_spending_requests', parent: 'budgets.line' },
    'claim': { table: 'budgets_claims' },
    'claim-item': { table: 'budgets_claim_items', parent: 'budgets.claim' },
    'award': { table: 'budgets_awards', parent: 'budgets.line' },
  }),
  abilities: defineAbilities('budgets', {
    // Aggregates only: no claimant is named under it.
    'budget.view': ability({ on: 'budgets.budget' }),
    'budget.manage': ability({ implies: ['budget.view'] }),
    'budget.approve': ability({ risk: 'privileged', implies: ['budget.view'] }),
    // Approves spending on a budget's lines; held through the fact holder-of (BC-14).
    'budget.hold': ability({ on: 'budgets.budget', implies: ['budget.view'] }),
    'category.manage': ability({}),
    'settings.manage': ability({ risk: 'privileged' }),
    // Ask to spend, and see one's own requests (BC-15).
    'request.make': ability({}),
    // Make, edit, submit and withdraw one's own claims (BC-19); the service shows only one's own.
    'claim.make': ability({}),
    // Every claim with its claimant and receipts; each read is audited (BC-21).
    'claim.view-all': ability({ risk: 'privileged', fresh: false, audit: 'read' }),
    // The treasurer: decides over budget (C3) and voids approved claims (BC-25).
    'claim.approve-any': ability({ risk: 'privileged', implies: ['claim.view-all'] }),
    // Records payments of approved claims and downloads the parent body's schedule (BC-29 to BC-32).
    'claim.pay': ability({ risk: 'privileged', implies: ['claim.view-all'] }),
    // Draft, offer, withdraw and close funding awards, and record the company's answer (BC-38).
    'award.manage': ability({ implies: ['budget.view'] }),
  }),

  // Read from budgets_holders at each request (decision 0009): authority from a fact, not a standing grant.
  facts: defineFacts('budgets', {
    'holder-of': factDecl({ on: 'budgets.budget', defaults: ['budgets.budget.hold'] }),
  }),

  settings: defineSettings('budgets', {
    // After a production's last performance, its budget is offered for closing.
    'close.after': setting.duration({ default: '60d', min: '7d', max: '1y', change: 'budgets.settings.manage', audience: 'staff' }),
    // An approved request that nothing has spent stops counting as committed after this.
    'requests.lapse-after': setting.duration({ default: '60d', min: '7d', max: '1y', change: 'budgets.settings.manage', audience: 'staff' }),
    // How long a decided request keeps its requester and description. Shortening it erases at the next run.
    'retention.requests': setting.duration({ default: '2y', min: '6mo', max: '7y', change: 'budgets.settings.manage', audience: 'staff', onChange: 'confirm' }),
    // An item without a receipt needs a reason; off, neither is asked.
    'claims.receipt-required': setting.boolean({ default: true, change: 'budgets.settings.manage', audience: 'public', quotable: true }),
    // Items spent longer ago than this are marked late for the approver; never refused.
    'claims.late-after': setting.duration({ default: '90d', min: '7d', max: '2y', change: 'budgets.settings.manage', audience: 'public', quotable: true }),
    // A claim above this with no request is marked "not asked first". Unset: never marked.
    'requests.expected-above': setting.money({ unset: true, min: 100, max: 1000000, change: 'budgets.settings.manage', audience: 'public', quotable: true }),
    // Above it a claim needs a second approver who holds claim.approve-any (C4). Unset: one approver.
    'claims.second-approval-above': setting.money({ unset: true, min: 100, max: 10000000, change: 'budgets.settings.manage', audience: 'public', quotable: true }),
    // How claims may be paid; each needs the matching Payments method.
    'claims.routes': setting.list({ default: ['bank-transfer'], of: 'choice', options: ['bank-transfer', 'parent-body', 'cash', 'cheque'], change: 'budgets.settings.manage', audience: 'staff' }),
    // Preselected on a new claim; one of the offered routes.
    'claims.default-route': setting.choice({ default: 'bank-transfer', options: ['bank-transfer', 'parent-body', 'cash', 'cheque'], change: 'budgets.settings.manage', audience: 'staff' }),
    // When an undecided claim or request is chased, and again each time this passes.
    'reminders.approver-after': setting.duration({ default: '7d', min: '1d', max: '60d', change: 'budgets.settings.manage', audience: 'staff' }),
    // An offered award asks the company to answer within this (BC-38).
    'awards.respond-within': setting.duration({ default: '14d', min: '1d', max: '90d', units: ['week', 'day'], change: 'budgets.settings.manage', audience: 'staff' }),
    // How long before its day to answer by the company is reminded of an offer it has not answered (BC-39).
    'awards.remind-before': setting.duration({ default: '3d', min: '1d', max: '30d', units: ['week', 'day'], change: 'budgets.settings.manage', audience: 'staff' }),
    // How long a claim, its items and receipts are kept after its last event. Shortening it erases at the next run.
    'retention.claims': setting.duration({ default: '6y', min: '2y', max: '10y', change: 'budgets.settings.manage', audience: 'staff', onChange: 'confirm' }),
  }),

  settingRules: defineSettingRules('budgets', [
    { id: 'routes-needed', check: s => Array.isArray(s['claims.routes']) && s['claims.routes'].length > 0 },
    { id: 'default-route-offered', check: s => !Array.isArray(s['claims.routes']) || s['claims.routes'].includes(s['claims.default-route']) },
  ]),

  tasks: {
    // Lapses approved requests past their date, anonymises decided ones past retention, closes lapsed awards and reminds of unanswered offers.
    'budgets.sweep-requests': task({ dailyAt: '04:50' }),
    // Chases undecided claims and requests, anonymises claims past retention, and checks lines over budget.
    'budgets.sweep-claims': task({ dailyAt: '05:00' }),
  },

  tables,

  jobs: {
    // BC-18: a licence fee waiting for its production's approved budget, deferring until there is one.
    'budgets.licence-fee': job({ payload: z.object({ eventId: z.string() }) }),
  },

  points: {
    // BC-39: who acts for an award's company, answered by Companies.
    'budgets.award-company': point({ kind: 'code', contract: 'award-company' }),
  },

  events: {
    announces: {
      'budgets.budget.approved': event({ version: 1, payload: z.object({ budgetId: z.string(), scope: z.enum(['production', 'department', 'season', 'general']), productionId: z.string().optional(), totalMinor: z.number().int(), currency: z.enum(['GBP', 'EUR', 'USD']) }), internal: false }),
      'budgets.budget.closed': event({ version: 1, payload: z.object({ budgetId: z.string() }), internal: false }),
      'budgets.claim.decided': event({ version: 1, payload: z.object({ claimId: z.string(), decision: z.enum(['approved', 'returned', 'declined', 'voided']), amountMinor: z.number().int() }), internal: true }),
      'budgets.award.offered': event({ version: 1, payload: z.object({ awardId: z.string(), productionId: z.string(), companyId: z.string(), amountMinor: z.number().int() }), internal: false }),
      'budgets.award.accepted': event({ version: 1, payload: z.object({ awardId: z.string(), productionId: z.string(), companyId: z.string(), amountMinor: z.number().int() }), internal: false }),
      'budgets.award.declined': event({ version: 1, payload: z.object({ awardId: z.string(), productionId: z.string(), companyId: z.string(), amountMinor: z.number().int() }), internal: false }),
      'budgets.request.decided': event({ version: 1, payload: z.object({ requestId: z.string(), decision: z.enum(['approved', 'declined']), amountMinor: z.number().int() }), internal: true }),
    },
    listens: {
      'core.module.enabled': 'categories',
      // A decision moves spent or committed: tell holders when a line goes over budget (BC-34).
      'budgets.claim.decided': 'over-budget',
      'budgets.request.decided': 'over-budget',
      'productions.licence.fee-due': 'licence-fee',
      'productions.licence.fee-withdrawn': 'licence-fee',
      // G5: funding awards follow a company merge.
      'companies.company.merged': 'company-merged',
    },
  },

  contributes: {
    'finance.system-account': [
      { id: 'claims-payable', name: 'Expense claims to pay', kind: 'liability' },
      { id: 'expenses', name: 'General expenses', kind: 'expense' },
      // Claims marked paid outside the app while Payments is off (ruling 8).
      { id: 'paid-outside', name: 'Claims paid outside the app', kind: 'asset' },
    ],
    // The Budget section of a production's Money tab, and its fact (BC-11, UI-46).
    'core.record-tab': [{ id: 'budgets.production', record: 'core.production', ability: 'budgets.budget.view', component: 'BudgetsProductionTab', order: 40, within: 'money' }],
    'core.record-fact': [{ id: 'budgets.production', record: 'core.production', ability: 'budgets.budget.view', component: 'BudgetsProductionFact', order: 40 }],
    'core.erasure-handler': [{ id: 'budgets', file: 'budgets' }],
    // The command palette's searches (spec 05).
    'core.search-source': [
      { id: 'budgets.claims', record: 'budgets.claim', ability: 'budgets.claim.view-all', route: '/api/budgets/search/claims', shells: ['console'] },
      { id: 'budgets.budgets', record: 'budgets.budget', ability: 'budgets.budget.view', route: '/api/budgets/search/budgets', shells: ['console'] },
    ],
    'core.record-resolver': [{ id: 'budgets.budget', file: 'budget' }, { id: 'budgets.line', file: 'line' }, { id: 'budgets.category', file: 'category' }, { id: 'budgets.request', file: 'request' }, { id: 'budgets.claim', file: 'claim' }, { id: 'budgets.award', file: 'award' }],
    // Receipts: images and PDFs on an item, read by its claimant and its approvers (BC-19, BC-21).
    'core.file-slot': [{ id: 'budgets.receipt', owner: 'budgets.claim-item', ability: 'budgets.claim.view-all', many: true, accepts: ['png' as const, 'jpeg' as const, 'webp' as const, 'pdf' as const], limit: 'core.files.document-limit', access: 'record' as const, textClass: 'personal' as const, clean: true }],
    'core.file-access': [{ id: 'budgets.claim-item', file: 'claim-item' }],
    // The theatre owes the person money, or has their claim still to decide (spec part 2).
    'core.erasure-hold': [{ id: 'budgets.claims', file: 'claims' }],
    'core.notification-type': [
      {
        id: 'budgets.award-offered',
        category: 'transactional' as const,
        side: 'audience' as const,
        channels: ['email' as const, 'inbox' as const],
        variables: { company: 'text' as const, title: 'text' as const, amount: 'text' as const, respond: 'text' as const, link: 'text' as const },
        link: '/account/funding',
        wording: {
          'en-GB': {
            subject: '{{ theatre }} offers {{ company }} {{ amount }}',
            body: '{{ theatre }} offers **{{ company }}** a funding award: {{ title }}, **{{ amount }}**.\n\nPlease accept or decline it by {{ respond }}.\n\n[See the offer]({{ link }})',
          },
        },
      },
      {
        id: 'budgets.request-to-approve',
        category: 'transactional' as const,
        side: 'members' as const,
        channels: ['email' as const, 'inbox' as const],
        variables: { person: 'text' as const, amount: 'text' as const, line: 'text' as const, budget: 'text' as const, link: 'text' as const },
        link: '/console/budgets/approvals',
        wording: {
          'en-GB': {
            subject: '{{ person }} asks to spend {{ amount }}',
            body: '{{ person }} asks to spend **{{ amount }}** on {{ line }}, in the budget {{ budget }}.\n\n[Approve or decline]({{ link }})',
          },
        },
      },
      {
        id: 'budgets.claim-to-approve',
        category: 'transactional' as const,
        side: 'members' as const,
        channels: ['email' as const, 'inbox' as const],
        variables: { person: 'text' as const, amount: 'text' as const, number: 'text' as const, title: 'text' as const, link: 'text' as const },
        link: '/console/budgets/approvals',
        wording: {
          'en-GB': {
            subject: 'Claim {{ number }} from {{ person }}: {{ amount }}',
            body: '{{ person }} claims **{{ amount }}** for {{ title }} (claim {{ number }}).\n\n[Review the claim]({{ link }})',
          },
        },
      },
      {
        id: 'budgets.claim-decided',
        category: 'transactional' as const,
        side: 'members' as const,
        channels: ['email' as const, 'inbox' as const],
        variables: { number: 'text' as const, title: 'text' as const, decision: 'text' as const, amount: 'text' as const, note: 'text' as const, link: 'text' as const },
        link: '/members/expenses',
        wording: {
          'en-GB': {
            subject: 'Your claim {{ number }} was {{ decision }}',
            body: 'Your claim {{ number }} for {{ title }} was {{ decision }}: **{{ amount }}**.\n\n{{ note }}\n\n[See your claim]({{ link }})',
          },
        },
      },
      {
        id: 'budgets.over-budget',
        category: 'transactional' as const,
        side: 'members' as const,
        channels: ['email' as const, 'inbox' as const],
        variables: { line: 'text' as const, budget: 'text' as const, amount: 'text' as const, link: 'text' as const },
        link: '/console/budgets',
        wording: {
          'en-GB': {
            subject: '{{ line }} in {{ budget }} is over budget',
            body: 'Spent and committed on **{{ line }}** in the budget {{ budget }} are now {{ amount }} over what was budgeted.\n\n[See the budget]({{ link }})',
          },
        },
      },
      {
        id: 'budgets.request-decided',
        category: 'transactional' as const,
        side: 'members' as const,
        channels: ['email' as const, 'inbox' as const],
        variables: { amount: 'text' as const, line: 'text' as const, decision: 'text' as const, note: 'text' as const, link: 'text' as const },
        link: '/members/expenses',
        wording: {
          'en-GB': {
            subject: 'Your request to spend {{ amount }} was {{ decision }}',
            body: 'Your request to spend **{{ amount }}** on {{ line }} was {{ decision }}.\n\n{{ note }}\n\n[See your requests]({{ link }})',
          },
        },
      },
    ],
    'core.count': [{ id: 'budgets.approvals', file: 'approvals' }, { id: 'budgets.funding', file: 'funding' }],
    // Figures for Reports (BC-35): aggregates only, keyed by production, season, line and department.
    'core.measure': [
      { id: 'budgets.budgeted', file: 'budgeted' },
      { id: 'budgets.committed', file: 'committed' },
      { id: 'budgets.spent', file: 'spent' },
      { id: 'budgets.claims-pending', file: 'claims-pending' },
      { id: 'budgets.claims-pending-value', file: 'claims-pending-value' },
    ],
    // Warns, never blocks, of claims still undecided with items spent in the period (BC-36).
    'finance.period-close-check': [{ id: 'budgets.claims-to-come', file: 'claims-to-come' }],
    // Ruling R8: under cash accounting a claim's input VAT counts as it is paid.
    'finance.vat-figures': [{ id: 'budgets' }],
    // Approved claims paid through Payments: the part clears claims payable and raises paid (BC-30, BC-31).
    'payments.disbursement': [{ id: 'budgets' }],
    // A bill line charged to a budget line, warning when over, fulfilling a request on approval (IE-24).
    'invoicing.cost-coding': [{ id: 'budgets' }],
    // BC-41: awards shown on a company's settlement, never posted.
    'companies.settlement-note': [{ id: 'awards' }],
    'core.navigation-area': [{ id: 'budgets.budgets', group: 'money', icon: 'i-lucide-piggy-bank', order: 50 }],
    'core.navigation': [
      { id: 'budgets.budgets', menu: 'console', group: 'money', section: 'everyday', area: 'budgets.budgets', to: '/console/budgets', icon: 'i-lucide-piggy-bank', ability: 'budgets.budget.view', order: 85 },
      // Shown to whoever has a request waiting on them: holders hold budgets one by one, so no ability names them all.
      { id: 'budgets.approvals', menu: 'console', group: 'money', section: 'everyday', area: 'budgets.budgets', to: '/console/budgets/approvals', icon: 'i-lucide-inbox', order: 86, count: 'budgets.approvals', hideEmpty: true },
      { id: 'budgets.awards', menu: 'console', group: 'money', section: 'everyday', area: 'budgets.budgets', to: '/console/budgets/awards', icon: 'i-lucide-award', ability: 'budgets.award.manage', order: 88 },
      { id: 'budgets.to-pay', menu: 'console', group: 'money', section: 'everyday', area: 'budgets.budgets', to: '/console/budgets/to-pay', icon: 'i-lucide-banknote-arrow-up', ability: 'budgets.claim.pay', order: 87 },
      // BC-39: on My account only for a contact of a company with a live award.
      { id: 'budgets.funding', menu: 'account', group: 'theatre', to: '/account/funding', match: '/account/funding', icon: 'i-lucide-hand-coins', ability: 'signed-in', order: 39, count: 'budgets.funding', hideEmpty: true },
      { id: 'budgets.expenses', menu: 'members', to: '/members/expenses', icon: 'i-lucide-receipt', ability: ['budgets.claim.make', 'budgets.request.make'], order: 40 },
      { id: 'budgets.categories', menu: 'admin', group: 'modules', to: '/admin/modules/budgets/categories', icon: 'i-lucide-tags', ability: 'budgets.category.manage', order: 35 },
    ],
  },
})
