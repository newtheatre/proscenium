// The bar (Bar specification): products, prices and outlets, and selling them through Payments, so
// one card-reader payment can take tickets and drinks together. The bar takes no money itself: every
// sale is a part of a Payments intent, and its income is posted to Finance by Payments' one sealed
// posting. Bar and Box office never import each other; both plug into Payments' till.
// This file grows with the build; it declares only what the code so far uses.
import { z } from 'zod'
import { ability, defineAbilities, defineFacts, defineModule, defineRecords, defineSettings, event, factDecl, setting, task } from '#kit'
import { tables } from './server/db/schema'

const change = 'bar.settings.manage'
// Reviews, re-checks and keeping records are counted in days: their controls offer no hours or seconds.
const DAYS = ['week', 'day'] as const

export default defineModule({
  id: 'bar',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  requires: ['payments', 'finance'],
  uses: ['front-of-house', 'promotions', 'reports'],

  settings: defineSettings('bar', {
    // Starts a bar sale's reference, so it is not mistaken for a booking reference.
    'sales.reference-prefix': setting.text({ default: 'B', minLength: 1, maxLength: 3, change, audience: 'staff' }),
    // The age check and the refusals register (tab 4, "The age check and refusals").
    'age-check.enabled': setting.boolean({ default: true, change, audience: 'staff', onChange: 'confirm' }),
    'age-check.minimum-age': setting.integer({ default: 18, min: 16, max: 25, change, audience: 'public', quotable: true, onChange: 'confirm' }),
    'age-check.challenge-age': setting.integer({ default: 25, min: 18, max: 30, change, audience: 'public', quotable: true }),
    'age-check.description': setting.boolean({ default: false, change, audience: 'public', onChange: 'confirm' }),
    'age-check.review-every': setting.duration({ default: '7d', min: '1d', max: '90d', units: DAYS, change, audience: 'staff' }),
    'retention.age-checks': setting.duration({ default: '730d', min: '180d', max: '3650d', units: DAYS, change, audience: 'public', quotable: true, onChange: 'confirm' }),
    // Allergens (tab 10, approved 17 November): the till's sheet, the public chart, and how often a label is read again.
    'allergens.enabled': setting.boolean({ default: true, change, audience: 'staff' }),
    'allergens.recheck-every': setting.duration({ default: '182d', min: '30d', max: '730d', units: DAYS, change, audience: 'staff' }),
    'allergens.statement': setting.text({ default: '', maxLength: 400, multiline: true, change, audience: 'public' }),
    'allergens.publish': setting.boolean({ default: true, change, audience: 'staff' }),
    // Stocktakes (tab 3, "A stocktake"): counters do not see the level unless this is switched off, how small a
    // difference the person who counted may approve themselves, and above what value a line's
    // difference needs a reason before the count is approved.
    'stocktake.blind': setting.boolean({ default: true, change, audience: 'staff' }),
    'stocktake.self-approve-under': setting.money({ default: 2000, min: 0, max: 100000, change, audience: 'staff', onChange: 'confirm' }),
    'stocktake.reason-over': setting.money({ default: 1000, min: 0, max: 100000, change, audience: 'staff' }),
    // An opening older than this, with no sale for an hour, is closed by the task (BAR-21).
    'openings.close-after': setting.duration({ default: '12h', min: '2h', max: '72h', units: ['hour'], change, audience: 'staff' }),
    // Bar tabs (tab 3, "Bar tabs"): off until switched on; the limits are copied onto a tab when it opens, 0 for none.
    // The largest share of a line a seller may take off it, with a reason (BAR-17); 0 switches line discounts off.
    'sales.max-discount-percent': setting.integer({ default: 100, min: 0, max: 100, change, audience: 'staff' }),
    'tabs.enabled': setting.boolean({ default: false, change, audience: 'staff' }),
    'tabs.limit': setting.money({ default: 5000, min: 0, max: 100000, change, audience: 'staff' }),
    'tabs.staff-limit': setting.money({ default: 3000, min: 0, max: 100000, change, audience: 'staff' }),
    'tabs.staff-reminder-after': setting.duration({ default: '30d', min: '1d', max: '365d', units: DAYS, change, audience: 'staff' }),
    'tabs.self-service-restricted': setting.boolean({ default: false, change, audience: 'staff', onChange: 'confirm' }),
    'retention.tab-names': setting.duration({ default: '400d', min: '30d', max: '3650d', units: DAYS, change, audience: 'public', quotable: true, onChange: 'confirm' }),
  }),

  // May hold a staff tab, or holds an open one: opens the members' area for "My bar tab", granting nothing.
  facts: defineFacts('bar', {
    'tab-holder': factDecl({ standing: true, defaults: [] }),
  }),

  records: defineRecords('bar', {
    'outlet': { table: 'bar_outlets' },
    'product': { table: 'bar_products' },
    'price-list': { table: 'bar_price_lists' },
    'category': { table: 'bar_categories' },
    'stock-item': { table: 'bar_stock_items' },
    'stock-location': { table: 'bar_stock_locations' },
    'delivery': { table: 'bar_deliveries', owner: 'created_by' },
    'stocktake': { table: 'bar_stocktakes', owner: 'started_by' },
    'product-preset': { table: 'bar_product_presets' },
    'opening': { table: 'bar_openings', owner: 'opened_by' },
    'sale': { table: 'bar_sales', owner: 'sold_by' },
    'tab': { table: 'bar_tabs', parent: 'bar.outlet', owner: 'holder_account' },
    'age-check': { table: 'bar_age_checks', owner: 'by' },
    'register-review': { table: 'bar_register_reviews', owner: 'reviewed_by' },
  }),
  abilities: defineAbilities('bar', {
    // Categories, products and their variants.
    'product.manage': ability(),
    // Privileged: a price is what customers are asked to pay, and a list's percentage changes them all.
    'price.manage': ability({ risk: 'privileged' }),
    // Outlets: the places that sell, and the list each sells from.
    'outlet.manage': ability(),
    // Stock items, where they are kept, and what each size uses up.
    'stock.manage': ability({ implies: ['stock.view'] }),
    // See how much each location holds, and how it moved.
    'stock.view': ability(),
    // Record deliveries and move stock between locations.
    'stock.receive': ability({ implies: ['stock.view'] }),
    // Write stock off as wasted, with a reason.
    'stock.waste': ability({ implies: ['stock.view'] }),
    // Count a location's stock and submit the count.
    'stock.count': ability({ implies: ['stock.view'] }),
    // Approve a count, which changes the levels, or send it back.
    'stocktake.approve': ability({ implies: ['stock.count'] }),
    // Use the bar's panel in the till, at an outlet.
    'sale.sell': ability({ on: 'bar.outlet' }),
    // Take some off a line at the till, with a reason, up to bar.sales.max-discount-percent.
    'sale.discount': ability({ on: 'bar.outlet' }),
    // Sell from an outlet whose price list is restricted, such as committee prices.
    'sale.use-restricted-price-list': ability({ on: 'bar.outlet' }),
    // Close an outlet's opening; the person who opened it may close it.
    'opening.manage': ability({ on: 'bar.outlet' }),
    // Let a seller who does not meet the outlet's sell requirement sell for this opening; never yourself.
    'sale.override-requirement': ability({ on: 'bar.outlet', risk: 'privileged' }),
    'settings.manage': ability({ risk: 'privileged' }),
    // The refusals register: reading it, and signing it as checked (which may erase a description).
    // Bar sales: reading them, and asking for a refund of one (approval and sending are Payments').
    'sale.view': ability(),
    'sale.refund': ability({ implies: ['sale.view'] }),
    // Open a floating bar tab and add sales to tabs at the till.
    'tab.open': ability({ on: 'bar.outlet' }),
    // Void another person's unpaid sale, or take a sale off a bar tab.
    'sale.void-any': ability({ on: 'bar.sale', owner: 'refuses', implies: ['sale.view'] }),
    // Have a staff tab and add to it yourself; it grants nothing over anyone else's tab.
    'tab.hold': ability(),
    // The Bar tabs screen and the names on tabs; writing a tab off or raising its limit, never your own or one you opened.
    'tab.view': ability({ on: 'bar.tab' }),
    'tab.write-off': ability({ on: 'bar.tab', risk: 'privileged', owner: 'refuses', implies: ['tab.view'] }),
    'age-check.view': ability(),
    'age-check.review': ability({ implies: ['age-check.view'] }),
    // Record and check allergens against labels. Everyone who sells reads them on the till.
    'allergens.manage': ability(),
    // Bar takings and items sold in Reports (REP-21), on a production so a producer may be given their own show's.
    'report.view': ability({ on: 'core.production' }),
    // Download the bar sales list and the licensing file, which carries refusal descriptions. Each download is audited.
    'report.export': ability({ risk: 'privileged', fresh: false, audit: 'read' }),
  }),

  tables,

  events: {
    announces: {
      // A sales feed for an outside accounts system: a sale and its opening, no person.
      'bar.sale.paid': event({ version: 1, payload: z.object({ saleId: z.string(), openingId: z.string() }), internal: false }),
      'bar.opening.closed': event({ version: 1, payload: z.object({ openingId: z.string(), outletId: z.string() }), internal: false }),
      // For the duty manager's night report. Never carries the description.
      'bar.sale.refunded': event({ version: 1, payload: z.object({ saleId: z.string(), refundId: z.string() }), internal: false }),
      // For a stock report or an outside purchasing system: what arrived where, no person.
      'bar.delivery.received': event({ version: 1, payload: z.object({ deliveryId: z.string(), locationId: z.string() }), internal: false }),
      // A count was approved and the levels changed.
      'bar.stocktake.approved': event({ version: 1, payload: z.object({ stocktakeId: z.string(), locationId: z.string() }), internal: false }),
      'bar.age-check.refused': event({ version: 1, payload: z.object({ ageCheckId: z.string(), openingId: z.string() }), internal: true }),
      // An item went below its reorder level: once a crossing, again only after it is back (BAR-38).
      'bar.stock-item.ran-low': event({ version: 1, payload: z.object({ stockItemId: z.string() }), internal: true }),
    },
    // Standard is made when the bar is switched on.
    listens: {
      'core.module.enabled': 'standard-price-list',
      // A refund of the bar's part failed or was declined: its reversals let go.
      'payments.refund.failed': 'refund-failed',
    },
  },

  tasks: {
    // Erases descriptions of people refused once their rows pass the register's retention.
    'bar.sweep-retention': task({ dailyAt: '04:40' }),
    // Closes openings left open (BAR-21).
    'bar.close-openings': task({ every: '5m' }),
    // Reminds the holders of staff tabs left unpaid (BAR-27).
    'bar.remind-staff-tabs': task({ dailyAt: '11:00' }),
    // Announces items newly below their reorder level, and tells whoever takes deliveries (BAR-38).
    'bar.watch-stock': task({ every: '5m' }),
  },

  contributes: {
    // Core has no staff topic yet, so stock alerts have one of their own that a person may switch off.
    'core.notification-topic': [{ id: 'bar.stock-alerts', side: 'members' as const, order: 92 }],
    // A floating tab's receipt to the address typed for it (BAR-28); a staff tab's holder, reminded of an
    // old unpaid tab (BAR-27); the person who started an opening the task closed (BAR-21), inbox only.
    'core.notification-type': [{
      id: 'bar.tab-receipt',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      variables: { outlet: 'text' as const, day: 'text' as const, items: 'text' as const, total: 'text' as const },
      wording: { 'en-GB': {
        subject: 'Your receipt from {{ outlet }}',
        body: 'Thank you for paying your tab at **{{ outlet }}** on {{ day }}.\n\n{{ items }}\n\n**Total paid: {{ total }}**',
      } },
    }, {
      id: 'bar.staff-tab-reminder',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { total: 'text' as const, since: 'text' as const },
      link: '/members/bar/tab',
      wording: { 'en-GB': {
        subject: 'Your bar tab: {{ total }} to pay',
        body: 'Your staff bar tab has been open since {{ since }} and comes to **{{ total }}**. Please pay it at the bar: ask for your staff tab at the till.',
        action: 'See my bar tab',
      } },
    }, {
      id: 'bar.opening-closed',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['inbox' as const],
      variables: { outlet: 'text' as const },
      link: '/console/bar/sales',
      wording: { 'en-GB': {
        subject: '{{ outlet }} was closed for you',
        body: 'The opening you started at **{{ outlet }}** had been left open with no sales, so it was closed automatically. Anything left unpaid in it was voided.',
        action: 'See bar sales',
      } },
    }, {
      id: 'bar.stock-item-low',
      category: 'optional' as const,
      side: 'members' as const,
      topic: 'bar.stock-alerts',
      digest: true,
      channels: ['inbox' as const, 'email' as const],
      link: '/console/bar/stock?show=low',
      variables: { item: 'text' as const },
      wording: { 'en-GB': { subject: '{{ item }} is running low', body: 'The bar\'s stock of **{{ item }}** has gone below its reorder level.', action: 'See what is low' } },
    }],
    'core.merge-handler': [{ id: 'bar.staff-tabs', file: 'staff-tabs' }],
    // Floating tabs found by the digest of one of the person's verified addresses (BAR-28): no account
    // column names them, so the bar finds them for the download and the erasure itself.
    'core.export-contributor': [{ id: 'bar.tabs', file: 'tabs' }],
    'core.erasure-handler': [{ id: 'bar.tabs', file: 'tabs' }],
    // Figures for Reports (REP-21), with the keys only the bar breaks down by. What open tabs owe is a
    // level: the ledger holds nothing until a tab is paid.
    'core.measure': ['takings', 'items-sold', 'tabs-owed'].map(file => ({ id: `bar.${file}`, file })),
    'reports.key': [{ id: 'bar.outlet', file: 'outlet' }, { id: 'bar.category', file: 'category' }, { id: 'bar.price-list', file: 'price-list' }],
    'reports.report': [{
      id: 'bar.takings',
      label: 'bar.ready-made.takings',
      description: 'bar.ready-made.takings.description',
      area: 'bar',
      scope: 'production',
      period: 'scope',
      breakdown: 'performance',
      figures: ['bar.takings', 'bar.items-sold', 'box-office.tickets-sold', 'box-office.admitted'],
      chart: 'bar',
      ability: 'bar.report.view',
      order: 10,
    }, {
      // Bar sales by category for a month (BAR-42); any of the bar's keys can be chosen instead.
      id: 'bar.sales',
      label: 'bar.ready-made.sales',
      description: 'bar.ready-made.sales.description',
      area: 'bar',
      scope: 'none',
      period: 'last-month',
      breakdown: 'bar.category',
      figures: ['bar.takings', 'bar.items-sold'],
      chart: 'bar',
      ability: 'bar.report.view',
      order: 20,
    }],
    // The bar's line of the privacy notice's "what we hold" table (/policies/privacy).
    'core.privacy-record': [
      { id: 'bar.tabs', holds: 'The name a bar tab is kept under, who holds a staff tab, and the address a tab\'s receipt goes to until it is sent', why: 'To know whose tab it is and who owes it', basis: 'Our legitimate interests in being paid for what we sell', keptFor: 'bar.retention.tab-names', order: 310 },
      { id: 'bar.age-checks', holds: 'That a sale at the bar was refused because of age', why: 'Licensing good practice expects a record of refusals', basis: 'Our legitimate interests in selling alcohol responsibly', keptFor: 'bar.retention.age-checks', order: 300 },
    ],
    'core.vocabulary': [{
      id: 'bar.refund-reason',
      label: 'Reasons for refunding a bar sale',
      terms: [
        { slug: 'wrong-item', label: 'Wrong item' },
        { slug: 'faulty', label: 'Faulty or off' },
        { slug: 'spilled', label: 'Spilled' },
        { slug: 'changed-mind', label: 'Customer changed their mind' },
        { slug: 'goodwill', label: 'Goodwill' },
        { slug: 'other', label: 'Other' },
      ],
    }, {
      id: 'bar.discount-reason',
      label: 'Reasons for discounting a bar sale',
      terms: [
        { slug: 'damaged', label: 'Damaged or poor serve' },
        { slug: 'long-wait', label: 'Long wait' },
        { slug: 'complaint', label: 'Complaint' },
        { slug: 'end-of-stock', label: 'End of stock' },
        { slug: 'other', label: 'Other' },
      ],
    }, {
      id: 'bar.park-label',
      label: 'Names for a parked bar sale',
      description: 'Where a sale set aside at the till is waiting, such as a table. A sale may be numbered instead.',
      terms: [
        { slug: 'coming-back', label: 'Coming back' },
        { slug: 'table-1', label: 'Table 1' },
        { slug: 'table-2', label: 'Table 2' },
        { slug: 'table-3', label: 'Table 3' },
        { slug: 'table-4', label: 'Table 4' },
      ],
    }, {
      id: 'bar.write-off-reason',
      label: 'Reasons for writing off a bar tab',
      terms: [
        { slug: 'left-unpaid', label: 'Left without paying' },
        { slug: 'cannot-reach', label: 'Cannot reach the holder' },
        { slug: 'hospitality', label: 'Hospitality we decided to cover' },
        { slug: 'mistake', label: 'Opened by mistake' },
        { slug: 'other', label: 'Other' },
      ],
    }, {
      id: 'bar.refusal-reason',
      label: 'Reasons for refusing a sale',
      terms: [
        { slug: 'no-id', label: 'No ID' },
        { slug: 'id-not-accepted', label: 'ID not accepted' },
        { slug: 'under-age', label: 'Under age' },
        { slug: 'proxy', label: 'Buying for someone under age' },
        { slug: 'drunk', label: 'Already drunk' },
        { slug: 'other', label: 'Other' },
      ],
    }, {
      id: 'bar.wastage-reason',
      label: 'Reasons for writing stock off',
      termClass: 'internal',
      terms: [
        { slug: 'broken', label: 'Broken or spilled' },
        { slug: 'out-of-date', label: 'Out of date' },
        { slug: 'gone-off', label: 'Gone off' },
        { slug: 'line-cleaning', label: 'Line cleaning' },
        { slug: 'staff', label: 'Staff drink' },
        { slug: 'other', label: 'Other' },
      ],
    }, {
      id: 'bar.variance-reason',
      label: 'Reasons a count differs',
      termClass: 'internal',
      terms: [
        { slug: 'miscounted', label: 'Counted wrongly before' },
        { slug: 'unrecorded-waste', label: 'Waste not recorded' },
        { slug: 'delivery-short', label: 'Delivery short or over' },
        { slug: 'free-drinks', label: 'Drinks given away' },
        { slug: 'unknown', label: 'Not known' },
      ],
    }, {
      id: 'bar.supplier',
      label: 'Bar suppliers',
      description: 'The businesses the bar buys stock from, named on a delivery.',
      ordering: 'alphabetical',
      terms: [],
    }],
    // Drinks paid for at the till, alone or on the same payment as tickets (tab 4).
    'payments.settlement': [{ id: 'bar' }],
    'payments.desk-basket': [{ id: 'bar' }],
    // Practice mode (BAR-59): the till on a stocked bar outlet, with a float and the practice card reader.
    'core.practice-scenario': [{
      id: 'bar.till',
      version: 1,
      label: 'bar.practice.till',
      summary: 'bar.practice.till-summary',
      minutes: 10,
      needs: ['bar', 'payments'],
      samples: ['core.tonight', 'payments.float', 'bar.stocked'],
      start: '/live/till',
      routes: ['/live/till'],
      abilities: ['payments.session.open', 'payments.session.view', 'payments.attempt.attest', 'bar.sale.sell', 'bar.opening.manage', 'bar.tab.open'],
      tasks: [
        { id: 'recipe-drink', label: 'bar.practice.recipe-drink' },
        { id: 'refuse-age', label: 'bar.practice.refuse-age', when: 'ageCheck' },
        { id: 'tab-drink', label: 'bar.practice.tab-drink', when: 'tabs' },
      ],
    }],
    'core.practice-sample': [{ id: 'bar.stocked', file: 'stocked' }],
    'core.practice-check': [{ id: 'bar.till', file: 'till' }],
    // Products, as something a promotion can take money off (the unified promotions design).
    'promotions.target': [{ id: 'bar.item', file: 'item' }],
    // Bar income, in full on the day the money is taken (tab 3, "What is posted to the ledger").
    'finance.system-account': [{ id: 'income', name: 'Bar income', kind: 'income' }],
    // Setting up the bar (BAR-05): products and an outlet are required; other price lists and who may sell are not.
    'core.setup-step': [
      { id: 'bar.first-product', required: true, to: '/admin/modules/bar/products', order: 60 },
      { id: 'bar.first-outlet', required: true, to: '/admin/modules/bar/outlets', order: 61 },
      { id: 'bar.price-lists', required: false, to: '/admin/modules/bar/outlets#price-lists', order: 62 },
      { id: 'bar.sellers', required: false, to: '/console/people/grants', order: 63 },
    ],
    // An unpaid bar tab holds its holder's erasure: a debt is not erased.
    'core.erasure-hold': [{ id: 'bar.tabs', file: 'tabs' }],
    'core.record-resolver': [
      { id: 'bar.outlet', file: 'outlet' },
      { id: 'bar.product', file: 'product' },
      { id: 'bar.price-list', file: 'price-list' },
      { id: 'bar.choice-group', file: 'choice-group' },
      { id: 'bar.sale', file: 'sale' },
      { id: 'bar.stock-item', file: 'stock-item' },
      { id: 'bar.tab', file: 'tab' },
    ],
    // Where people look (BAR-45): a performance's Bar tab, Front of house's figure and night report
    // section, the command palette, and four health checks.
    'core.record-tab': [{ id: 'bar.performance', record: 'core.performance', ability: 'bar.report.view', onRecord: true, component: 'BarPerformanceTab', order: 60 }],
    'front-of-house.tonight-figure': [{ id: 'bar.takings', file: 'takings' }],
    'front-of-house.report-section': [{ id: 'bar.bar', file: 'bar' }],
    // So a steward on shift in the outlet's venue may sell there (0009).
    'front-of-house.worked-at': [{ id: 'bar.outlet', file: 'outlet' }],
    'core.search-source': [
      { id: 'bar.products', record: 'bar.product', ability: 'bar.product.manage', route: '/api/bar/search/products', shells: ['console'] },
      { id: 'bar.stock-items', record: 'bar.stock-item', ability: 'bar.stock.view', route: '/api/bar/search/stock-items', shells: ['console'] },
      { id: 'bar.sales', record: 'bar.sale', ability: 'bar.sale.view', route: '/api/bar/search/sales', shells: ['console'] },
    ],
    'core.health-check': ['stock-levels', 'payments-waiting', 'openings-left-open', 'unpriced', 'ledger-agrees'].map(file => ({ id: `bar.${file}`, file })),
    // The console's Bar group for everyday work; set-up screens are tabs of the bar's page in Admin.
    // Sizes on sale whose labels are not all read, as a card on the console home for whoever records allergens.
    // A refusals register not signed within bar.age-check.review-every, as an overdue card for whoever may sign it.
    'core.count': [{ id: 'bar.my-tab-owed', file: 'my-tab-owed' }, { id: 'bar.allergens-unchecked', file: 'allergens-unchecked' }, { id: 'bar.register-overdue', file: 'register-overdue' }, { id: 'bar.openings-held', file: 'openings-held' }],
    // Tonight's bar takings, on the console home's grid.
    'core.home-figure': [{ id: 'bar.takings', file: 'takings' }],
    'core.home-card': [
      { id: 'bar.allergens', home: 'console', ability: 'bar.allergens.manage', component: 'BarAllergensCard', urgency: 'info', count: 'bar.allergens-unchecked' },
      { id: 'bar.register', home: 'console', ability: 'bar.age-check.review', component: 'BarRegisterCard', urgency: 'overdue', count: 'bar.register-overdue' },
      { id: 'bar.openings', home: 'console', ability: 'bar.opening.manage', component: 'BarOpeningsCard', urgency: 'today', count: 'bar.openings-held' },
    ],
    // ::allergen-chart in a theatre's own page: a link to the public chart, there only while it is published.
    'core.public-component': [
      { id: 'allergen-chart', component: 'BarAllergenChartLink', alias: 'allergen-chart', description: 'A link to the public allergen chart, shown only while the chart is published (label, to change its words).' },
    ],
    'core.navigation': [
      // Bar > Sell: Payments' till narrowed to the bar's panel. The combined till is /live/till.
      { id: 'bar.sell', menu: 'console', group: 'bar', section: 'everyday', to: '/console/bar/sell', icon: 'i-lucide-shopping-basket', ability: 'bar.sale.sell', order: 10 },
      // Bar sales also closes an outlet's opening (S5), so whoever may do either finds it.
      { id: 'bar.sales', menu: 'console', group: 'bar', section: 'everyday', to: '/console/bar/sales', match: '/console/bar/sales', icon: 'i-lucide-receipt', ability: ['bar.sale.view', 'bar.opening.manage'], order: 15 },
      // Ruling 17: someone whose bar.tab.hold has ended still reaches their open tab to see what they owe.
      // Declared first, so the address resolves here; the route itself asks for the fact.
      { id: 'bar.my-tab-owed', menu: 'members', to: '/members/bar/tab', match: '/members/bar/tab', icon: 'i-lucide-notebook-pen', order: 60, count: 'bar.my-tab-owed', hideEmpty: true },
      { id: 'bar.my-tab', menu: 'members', to: '/members/bar/tab', match: '/members/bar/tab', icon: 'i-lucide-notebook-pen', ability: 'bar.tab.hold', order: 60 },
      { id: 'bar.tabs', menu: 'console', group: 'bar', section: 'everyday', to: '/console/bar/tabs', match: '/console/bar/tabs', icon: 'i-lucide-notebook-pen', ability: 'bar.tab.view', order: 17 },
      // Stock is one screen with tabs: levels, deliveries and counts, each for whoever may open it.
      // Takings by payment method against the ledger (BAR-42), for whoever reads the bar's reports.
      { id: 'bar.takings', menu: 'console', group: 'bar', section: 'everyday', to: '/console/bar/takings', icon: 'i-lucide-scale', ability: 'bar.report.view', order: 20 },
      { id: 'bar.stock-levels', menu: 'console', group: 'bar', section: 'everyday', to: '/console/bar/stock', match: '/console/bar/stock', icon: 'i-lucide-package', ability: 'bar.stock.view', order: 25 },
      // Products holds the choices that products share, as a section at its foot.
      { id: 'bar.products', menu: 'admin', group: 'modules', to: '/admin/modules/bar/products', match: '/admin/modules/bar/products', icon: 'i-lucide-wine', ability: 'bar.product.manage', order: 10 },
      { id: 'bar.age-checks', menu: 'console', group: 'bar', section: 'setup', to: '/console/bar/age-checks', icon: 'i-lucide-id-card', ability: 'bar.age-check.view', order: 40 },
      // Outlets holds the price lists they sell from, so whoever sets up either finds the tab.
      { id: 'bar.outlets', menu: 'admin', group: 'modules', to: '/admin/modules/bar/outlets', match: '/admin/modules/bar/outlets', icon: 'i-lucide-store', ability: ['bar.outlet.manage', 'bar.price.manage'], order: 30 },
      { id: 'bar.stock', menu: 'admin', group: 'modules', to: '/admin/modules/bar/stock', icon: 'i-lucide-package', ability: 'bar.stock.manage', order: 35 },
    ],
  },
})
