// Box office: what is on sale, who holds which seats, orders and tickets (Box office specification,
// parts 2 to 6). It requires Payments, which collects and refunds, and Finance, where sales are
// posted. It names no module that provides a member price: that is a requirement reference checked
// through the kit. This file grows with the build; it declares only what the code so far uses.
import { z } from 'zod'
import { ability, defineAbilities, defineModule, defineRecords, defineSettingRules, defineSettings, event, job, point, setting, task } from '#kit'
import { tables } from './server/db/schema'
import { bookingSchema } from './shared/import-booking'

const change = 'box-office.settings.manage'
const performance = z.object({ performanceId: z.string() })

export default defineModule({
  id: 'box-office',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  requires: ['payments', 'finance'],
  // Form builder joins this list with the checkout questions (R-17), once its module id exists.
  uses: ['front-of-house', 'communications', 'promotions', 'maintenance', 'reports', 'companies', 'festival'],

  settings: defineSettings('box-office', {
    'baskets.hold-for': setting.duration({ default: '10m', min: '2m', max: '60m', change, audience: 'public', quotable: true }),
    'baskets.pay-within': setting.duration({ default: '15m', min: '5m', max: '60m', change, audience: 'public' }),
    // The one extension a buyer may take by button in the basket's last minute (BO-24); nought offers none.
    'baskets.extend-by': setting.duration({ default: '5m', min: '0m', max: '30m', change, audience: 'public', quotable: true }),
    'orders.desk-seat-cap': setting.integer({ default: 30, min: 1, max: 500, change, audience: 'staff' }),
    'orders.seat-cap': setting.integer({ default: 8, min: 1, max: 50, change, audience: 'public', quotable: true }),
    // What the tickets and booking terms say (/policies/tickets): the youngest a buyer may be, whether
    // tickets may be given away, whether the box office swaps tickets and until when, and how soon a
    // refund is paid when the theatre cancels. The terms quote them; a buyer's own swap is held to the swap cut-off.
    'orders.buyer-minimum-age': setting.integer({ default: 18, min: 13, max: 21, change, audience: 'public', quotable: true, onChange: 'confirm' }),
    'tickets.transferable': setting.boolean({ default: true, change, audience: 'public', onChange: 'confirm' }),
    'exchanges.offered': setting.boolean({ default: false, change, audience: 'public', onChange: 'confirm' }),
    'exchanges.until-before': setting.duration({ default: '24h', min: '0m', max: '30d', change, audience: 'public', quotable: true }),
    // Buyers swapping their own tickets from the booking link, until exchanges.until-before (BO-55; shipped off, question 6).
    'exchanges.by-buyer': setting.boolean({ default: false, change, audience: 'public', quotable: true, onChange: 'confirm' }),
    'exchanges.fee': setting.money({ default: 0, min: 0, max: 5000, change, audience: 'public', quotable: true, onChange: 'confirm' }),
    'refunds.pay-within': setting.duration({ default: '14d', min: '1d', max: '30d', change, audience: 'public', quotable: true, onChange: 'confirm' }),
    // How long after curtain the desk may still sell, for latecomers.
    'sales.desk-until-after': setting.duration({ default: '30m', min: '0m', max: '4h', change, audience: 'staff' }),
    // Whether the till offers to admit the buyer as the sale is made; off where the door admits everyone (Matt, 19 November).
    'sales.desk-admit': setting.boolean({ default: true, change, audience: 'staff' }),
    // Whether tickets or a pass sold at the till need an email for the receipt, so the buyer has their tickets (Matt, 19 November).
    'sales.desk-email': setting.boolean({ default: false, change, audience: 'staff' }),
    // The email providers the till's buyer box offers after a typed name ("Use sam@gmail.com"). Filed
    // under Till rather than among the closing times it once sat with.
    // How much the public pages say about seats left (seats-left.ts); staff screens always show the count.
    'availability.seats-left': setting.choice({ default: 'count', options: ['count', 'progress', 'nearly-full', 'sold-out'], change, audience: 'public' }),
    'availability.threshold-unit': setting.choice({ default: 'share', options: ['share', 'seats'], change, audience: 'public' }),
    'availability.threshold-share': setting.integer({ default: 10, min: 1, max: 100, unit: 'box-office.units.percent-of-house', change, audience: 'public' }),
    'availability.show-remaining-under': setting.integer({ default: 20, min: 0, max: 1000, unit: 'box-office.units.seats', change, audience: 'public' }),
    'sales.close-before': setting.duration({ default: '0m', min: '0m', max: '7d', change, audience: 'public', quotable: true }),
    // What is in force is `reserve` whenever no online payment provider is connected, whatever this says.
    'checkout.payment-timing': setting.choice({ default: 'pay-now', options: ['pay-now', 'reserve', 'buyer-chooses'], change, audience: 'public', onChange: 'confirm' }),
    // Off as shipped (Matt, 21 November 2026): a guest's reservation is made at once and the email is the receipt.
    'reservations.confirm-email': setting.boolean({ default: false, change, audience: 'public' }),
    'reservations.max-tickets-per-order': setting.integer({ default: 8, min: 1, max: 50, change, audience: 'public', quotable: true }),
    'reservations.max-tickets-per-person': setting.integer({ default: 8, min: 1, max: 50, change, audience: 'public', quotable: true }),
    'reservations.release-before': setting.duration({ default: '10m', min: '0m', max: '24h', change, audience: 'public', quotable: true, onChange: 'confirm' }),
    // Buyers cancelling their own paid tickets from the booking link; shipped off (Matt, question 6).
    'cancellations.by-buyer': setting.boolean({ default: false, change, audience: 'public', quotable: true, onChange: 'confirm' }),
    'cancellations.until-before': setting.duration({ default: '24h', min: '0m', max: '30d', change, audience: 'public', quotable: true }),
    // Kept from each ticket when staff refund less the fee, and on every buyer's cancellation.
    'cancellations.fee': setting.money({ default: 0, min: 0, max: 5000, change, audience: 'public', quotable: true, onChange: 'confirm' }),
    // The theatre cancelling gives the booking fee back too, unless switched off.
    'cancellations.refund-fee-on-cancelled-show': setting.boolean({ default: true, change, audience: 'public', quotable: true, onChange: 'confirm' }),
    // A booking fee (BO-15): none by default; once or per paid ticket; online, and at the desk if switched on.
    'fees.booking-fee': setting.money({ default: 0, min: 0, max: 2000, change, audience: 'public', quotable: true, onChange: 'confirm' }),
    'fees.booking-fee-per': setting.choice({ default: 'order', options: ['order', 'ticket'], change, audience: 'public', onChange: 'confirm' }),
    'fees.booking-fee-at-desk': setting.boolean({ default: false, change, audience: 'staff', onChange: 'confirm' }),
    // Off, a request for complimentary tickets is issued at once, with no approver (Matt, 2026-11-17).
    'comps.needs-approval': setting.boolean({ default: true, change, audience: 'staff', onChange: 'confirm' }),
    'comps.per-request': setting.integer({ default: 4, min: 1, max: 50, change, audience: 'staff' }),
    // Unset means no cap on approved complimentary tickets for one performance.
    'comps.per-performance': setting.integer({ unset: true, min: 0, max: 1000, change, audience: 'staff' }),
    // The theatre's usual ticket preset, which a new show's tickets start from (show walkthrough, decision 2).
    'presets.usual': setting.custom({ schema: z.string().regex(/^tps_[2-7a-z]{26}$/), unset: true, change: 'box-office.pricing.manage', audience: 'staff' }),
    // A date added to a run that is on sale goes on sale too, with the run's seats and prices (show walkthrough, decision 3).
    'runs.open-new-dates': setting.boolean({ default: true, change, audience: 'staff' }),
    // Seats for wheelchair spaces not yet booked are kept back from ordinary sale until this long before
    // the start, then go on general sale (show walkthrough, decision 6). Nought keeps none back.
    'wheelchair.keep-seats-before': setting.duration({ default: '24h', min: '0m', max: '7d', change, audience: 'staff' }),
    'retention.holds': setting.duration({ default: '90d', min: '0d', max: '3650d', change, audience: 'public', quotable: true, onChange: 'confirm' }),
    // The waiting list for a sold-out performance (BO-60, BO-61): how long an offer holds seats, and
    // when automatic offers stop before curtain, after which seats that come back simply go on sale.
    'waiting-list.enabled': setting.boolean({ default: true, change, audience: 'public' }),
    'waiting-list.offer-for': setting.duration({ default: '2h', min: '10m', max: '48h', change, audience: 'public', quotable: true }),
    'waiting-list.stop-before': setting.duration({ default: '2h', min: '0m', max: '7d', change, audience: 'public' }),
    'retention.waiting-list': setting.duration({ default: '30d', min: '0d', max: '365d', change, audience: 'public', quotable: true, onChange: 'confirm' }),
    // The door counter (BO-73): Out for timed performances too, how long a press can be undone from
    // the device, and the share of capacity at which it starts to warn.
    'door.count-out': setting.boolean({ default: false, change, audience: 'staff' }),
    'door.undo-within': setting.duration({ default: '2m', min: '0m', max: '15m', change, audience: 'staff' }),
    'door.full-warning': setting.integer({ default: 90, min: 50, max: 100, unit: 'box-office.units.percent-of-house', change, audience: 'staff' }),
  }),

  // An offer may not outlive the sale (part 7, "Rules across settings"); equal is allowed, as the defaults are.
  settingRules: defineSettingRules('box-office', [
    { id: 'offer-inside-sale', check: s => (s['waiting-list.offer-for'] as number) <= (s['waiting-list.stop-before'] as number) + (s['sales.close-before'] as number) },
  ]),

  records: defineRecords('box-office', {
    'order': { table: 'box_office_orders', owner: 'account_id' },
    'ticket-type': { table: 'box_office_ticket_types' },
    'ticket-preset': { table: 'box_office_ticket_presets' },
    'seating-layout': { table: 'box_office_seating_layouts' },
    'pass-type': { table: 'box_office_pass_types' },
    'pass': { table: 'box_office_passes', owner: 'account_id' },
    // The requester owns the request; a grant on a performance or its production reaches it.
    'comp-request': { table: 'box_office_comp_requests', parent: 'core.performance', owner: 'requested_by' },
  }),
  abilities: defineAbilities('box-office', {
    'performance.manage': ability({ on: 'core.performance' }),
    'performance.exceed-venue': ability({ on: 'core.performance', risk: 'privileged' }),
    'pricing.manage': ability({ on: 'core.production' }),
    // Selling a ticket type with a requirement to someone the seller has checked by hand, such as a
    // member not yet recorded. Audited with the seller; the online buyer never has it.
    'ticket-type.override-requirement': ability({ on: 'core.performance' }),
    // Seeing orders includes finding them by the buyer's name or address.
    'order.view': ability({ on: 'box-office.order', owner: 'grants', implies: ['core.account.find'] }),
    'order.sell': ability({ on: 'core.performance', implies: ['order.view'] }),
    // Staff holds (BO-36): seats kept off sale with a label, given back or sold from at the desk.
    'hold.manage': ability({ on: 'core.performance' }),
    'order.take-payment': ability({ on: 'box-office.order', implies: ['order.view'] }),
    'order.release': ability({ on: 'box-office.order', implies: ['order.view'] }),
    // Cancelling does not imply refunding: staff with only the first cancel with no refund.
    'order.cancel': ability({ on: 'box-office.order', risk: 'privileged', owner: 'refuses', implies: ['order.view'] }),
    // Exchanging a paid ticket for a cheaper one also needs order.refund, for the difference.
    'order.exchange': ability({ on: 'box-office.order', owner: 'refuses', implies: ['order.view'] }),
    'order.refund': ability({ on: 'box-office.order', risk: 'privileged', owner: 'refuses', implies: ['order.view'] }),
    // Bringing in bookings from another system, for a theatre moving here part-way through a season.
    'order.import': ability({ risk: 'privileged' }),
    // The door finds a booking by the buyer's name as well as by its reference.
    'ticket.admit': ability({ on: 'core.performance', implies: ['core.account.find'] }),
    // Undoing a door count after the undo window, with a reason (BO-73, HC5).
    'headcount.correct': ability({ on: 'core.performance', implies: ['ticket.admit'] }),
    // Sales reports, by grant on a production for a visiting company's manager.
    'report.view': ability({ on: 'core.production' }),
    'report.export': ability({ on: 'core.production', implies: ['report.view'] }),
    // Asking for complimentary tickets names who they are for, by address.
    'comp.request': ability({ on: 'core.performance' }),
    // Approving issues the tickets. Never your own request.
    'comp.approve': ability({ on: 'box-office.comp-request', risk: 'privileged', owner: 'refuses' }),
    // Setting up passes, their prices and what they cover (BO-64).
    'pass.manage': ability({ implies: ['core.account.find'] }),
    // The waiting list's queue for a performance, and offering seats from it by hand.
    'waitlist.manage': ability({ on: 'core.performance' }),
    'settings.manage': ability({ risk: 'privileged' }),
  }),

  tables,

  // Door codes are signed so a device can check one with no connection. A key must outlast the
  // longest-lived thing signed under it, and a membership card can run for three years.
  signing: [{ purpose: 'box-office.door-code', rotateEvery: '90d', keepFor: '1460d' }],

  points: {
    // Another kind of code the door reads, such as a membership card. Signed here, under the same
    // purpose, so no other module handles a key; a scan of one shows what it says and admits nobody.
    'box-office.door-code': point({ kind: 'code', contract: 'door-code' }),
    // A ticket type a module needs, such as a companion ticket for the access scheme or a member
    // price. Box office makes it and keeps it in step: the module owns its kind, its requirements
    // and whether it needs a paid ticket beside it, and people only rename, order, retire and price it.
    'box-office.ticket-type': point({
      kind: 'data',
      schema: z.object({
        id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
        name: z.string().min(1).max(60), // not-policy: as long as a name a person may type
        kind: z.enum(['standard', 'concession', 'companion', 'complimentary']),
        requirementRefs: z.array(z.string().min(3)).max(10).optional(), // not-policy: a short list of alternatives
        needsPaidTicket: z.boolean().optional(),
        maxPerHolder: z.number().int().min(1).max(50).optional(), // not-policy: the order cap's own ceiling
        recheckAtEntry: z.boolean().optional(),
        proofNote: z.string().max(120).optional(), // not-policy: one line
        sort: z.number().int().min(0).optional(),
      }).strict(),
    }),
  },

  events: {
    announces: {
      // Sale state is public: useful to a website or a listings feed.
      'box-office.performance.opened': event({ version: 1, payload: performance, internal: false }),
      'box-office.performance.paused': event({ version: 1, payload: performance, internal: false }),
      // The sales feed an outside system most plausibly wants. No person is named in either.
      'box-office.order.reserved': event({ version: 1, payload: z.object({ orderId: z.string(), performanceIds: z.array(z.string()) }), internal: false }),
      'box-office.order.confirmed': event({ version: 1, payload: z.object({ orderId: z.string(), performanceIds: z.array(z.string()) }), internal: false }),
      // An abandoned basket or an unpaid order is noise outside, and a trace of someone who did not buy.
      'box-office.order.expired': event({ version: 1, payload: z.object({ orderId: z.string() }), internal: true }),
      'box-office.order.exchanged': event({ version: 1, payload: z.object({ orderId: z.string(), cancellationId: z.string() }), internal: false }),
      'box-office.comp-request.requested': event({ version: 1, payload: z.object({ requestId: z.string() }), internal: true }),
      'box-office.comp-request.decided': event({ version: 1, payload: z.object({ requestId: z.string(), state: z.enum(['issued', 'declined', 'withdrawn']) }), internal: true }),
      // Once, when the people counted inside first reach the performance's capacity (BO-73).
      'box-office.headcount.full': event({ version: 1, payload: z.object({ performanceId: z.string(), inside: z.number().int(), capacity: z.number().int() }), internal: false }),
      'box-office.order.cancelled': event({ version: 1, payload: z.object({ orderId: z.string(), cancellationId: z.string() }), internal: false }),
      // Movement on the waiting list. Its people have no account, so nothing outside needs to hear of it.
      'box-office.waitlist-entry.offered': event({ version: 1, payload: z.object({ entryId: z.string() }), internal: true }),
      'box-office.waitlist-entry.lapsed': event({ version: 1, payload: z.object({ entryId: z.string() }), internal: true }),
    },
    // The decision recorded for the bookings is carried out when the core's change goes through (R-11).
    listens: {
      // Makes the ticket types a module declares when it is switched on, Box office's own included.
      'core.module.enabled': 'managed-ticket-types',
      'core.performance.cancelled': 'follow-cancel',
      'core.performance.rescheduled': 'follow-reschedule',
      'core.performance.moved': 'follow-move',
      // A newly scheduled performance takes its run's set-up, or its ticket preset, and goes on sale with the run.
      'core.performance.scheduled': 'follow-schedule',
      'core.production.updated': 'follow-guidance',
    },
  },

  jobs: {
    // One booking of a decision to refund everyone, so a refund that fails is retried and listed without holding up the rest.
    'box-office.cancel-order': job({ payload: z.object({ orderId: z.string(), performanceId: z.string(), what: z.string() }), retries: 8 }),
    // A share of an import of bookings from another system, on the bulk lane so a large file never holds up the prompt one.
    'box-office.import-bookings': job({ payload: z.object({ importId: z.string(), bookings: z.array(bookingSchema) }), lane: 'bulk' }),
  },

  tasks: {
    // Expires lapsed baskets no purchase cleaned up, gives back ended staff holds, then moves the waiting
    // list on: lapsed offers, the next offers, closed performances and old places.
    'box-office.sweep-holds': task({ every: '5m' }),
    // Puts on sale each draft whose on-sale time has come and whose set-up is complete.
    'box-office.open-sales': task({ every: '5m' }),
    // Moves ticket money from deferred to income once its performance has taken place. The one trigger for it.
    'box-office.recognise-income': task({ dailyAt: '04:10' }),
    // Releases reservations nobody has paid for, at the time the theatre set before the start.
    'box-office.release-reservations': task({ every: '5m' }),
  },

  contributes: {
    // Figures for Reports (REP-02): tickets from Box office's tables, money from its own ledger accounts.
    // Its ready-made report for Reports (REP-04), when Reports is on.
    'reports.key': [{ id: 'box-office.ticket-type', file: 'ticket-type' }, { id: 'box-office.channel', file: 'channel' }, { id: 'box-office.pass-type', file: 'pass-type' }],
    'reports.report': [{
      id: 'box-office.sales-and-attendance',
      label: 'box-office.ready-made.sales-and-attendance',
      description: 'box-office.ready-made.sales-and-attendance.description',
      area: 'box-office',
      scope: 'production',
      period: 'scope',
      breakdown: 'performance',
      figures: ['box-office.tickets-sold', 'box-office.tickets-reserved', 'box-office.tickets-comp', 'box-office.admitted', 'box-office.capacity', 'box-office.capacity-filled', 'box-office.face-value', 'box-office.gross', 'box-office.net'],
      chart: 'bar',
      ability: 'box-office.report.view',
      order: 10,
    }],
    // Setting up Box office (part 5): the ticket types it sells, and prices for them, which selling needs.
    'core.setup-step': [{ id: 'box-office.ticket-types', file: 'ticket-types' }, { id: 'box-office.prices', file: 'prices' }],
    'core.measure': ['tickets-sold', 'tickets-reserved', 'tickets-comp', 'tickets-issued', 'face-value', 'admitted', 'orders', 'bookers', 'capacity', 'capacity-filled', 'gross', 'refunds', 'net', 'net-of-vat', 'headcount-in', 'walk-ups', 'passes-sold', 'pass-income', 'pass-entries'].map(file => ({ id: `box-office.${file}`, file })),
    // Links already sent by email keep working while maintenance mode closes the site: a booking's
    // tickets (and cancelling from them) and confirming a reservation.
    'maintenance.open-address': [
      { id: 'box-office.order-page', prefix: '/book/order/' },
      { id: 'box-office.order-link', prefix: '/api/box-office/orders/link' },
      { id: 'box-office.waiting-list-page', prefix: '/book/waiting-list/' },
      { id: 'box-office.waiting-list', prefix: '/api/box-office/waiting-list/' },
      { id: 'box-office.confirm-page', prefix: '/book/confirm/' },
      { id: 'box-office.confirm', prefix: '/api/box-office/reservations/confirm' },
    ],
    // Tickets, as a kind of item a promotion can apply to or require.
    'promotions.target': [{ id: 'box-office.ticket', file: 'ticket' }, { id: 'box-office.pass', file: 'pass' }],
    // The box office's lines of the privacy notice's "what we hold" table (/policies/privacy).
    // The terms a buyer agrees to by booking. Their text is content/policies/tickets/*.md.
    'core.policy': [
      { id: 'tickets', title: 'Tickets and booking', summary: 'The terms for booking, paying, reserved tickets, cancelling and what happens if we cancel.', order: 15, kind: 'terms', accepted: 'checkout' },
    ],
    'core.privacy-record': [
      { id: 'box-office.orders', holds: 'Your bookings: what you booked, what you paid, exchanges and cancellations, and when a ticket was scanned', why: 'To supply what you bought, and because the law requires records of sales', basis: 'To carry out our contract with you, and a legal duty (tax and accounting law)', keptFor: 'For as long as tax and accounting law requires', order: 100 },
      { id: 'box-office.holds', holds: 'Tickets held in a basket and never bought', why: 'To keep seats from being sold twice, and to spot misuse', basis: 'Our legitimate interests in selling tickets fairly', keptFor: 'box-office.retention.holds', order: 110 },
      { id: 'box-office.waiting-list', holds: 'Your email address and how many seats you want, when you join the waiting list for a sold-out performance', why: 'To offer you seats that come back', basis: 'Your request to join the waiting list', keptFor: 'box-office.retention.waiting-list', order: 120 },
    ],
    // The ticket types whose rules Box office itself fixes. Companion tickets are for people on the
    // access scheme, up to the companions it allows them (core.access-scheme:companions); complimentary
    // tickets are issued only by approving a request, never sold.
    'box-office.ticket-type': [
      { id: 'companion', name: 'Companion', kind: 'companion', requirementRefs: ['core.access-scheme:companions'], needsPaidTicket: true, recheckAtEntry: false, sort: 90 },
      { id: 'complimentary', name: 'Complimentary', kind: 'complimentary', sort: 99 },
      // The type a pass entry's line carries (pass-entries.ts), so the ticket scans, cancels and counts as
      // any other. A pass is not a ticket type: this one is never listed, priced or sold, and a line of
      // it is shown under its pass's name.
      { id: 'pass-entry', name: 'Pass', kind: 'complimentary', sort: 98 },
      // A wheelchair space for someone on the access scheme who stays in their wheelchair (Matt,
      // 2026-11-17). It has no price of its own: it costs the lowest price the buyer can have in its
      // band (prices.ts), and an application not yet decided is enough, with the booking flagged.
      { id: 'wheelchair', name: 'Wheelchair space', kind: 'standard', requirementRefs: ['core.access-scheme:wheelchair'], recheckAtEntry: false, sort: 80 },
      // The ordinary access ticket, for everyone else on the scheme (Matt, 2026-11-18), priced the same
      // way: each person sees only the one of the two that fits them.
      { id: 'access', name: 'Access', kind: 'standard', requirementRefs: ['core.access-scheme:seat'], recheckAtEntry: false, sort: 79 },
    ],
    // Box office owns its part of a payment: it makes the sale real when the money arrives.
    'payments.settlement': [{ id: 'box-office' }],
    // Practice mode (BO-77): the door on a house mostly sold, a sale at the desk, and the sample set behind them.
    'core.practice-scenario': [
      {
        id: 'box-office.door-scan',
        version: 2,
        label: 'box-office.practice.door-scan',
        summary: 'box-office.practice.door-scan-summary',
        minutes: 10,
        needs: ['box-office'],
        samples: ['core.tonight', 'box-office.sold-house'],
        start: '/live/door/{tonight}',
        routes: ['/live/door'],
        abilities: ['box-office.ticket.admit', 'box-office.order.view', 'box-office.order.release'],
        tasks: [
          { id: 'admit-five', label: 'box-office.practice.admit-five' },
          { id: 'by-name', label: 'box-office.practice.by-name' },
          { id: 'refuse-tomorrow', label: 'box-office.practice.refuse-tomorrow' },
          { id: 'release-unpaid', label: 'box-office.practice.release-unpaid' },
        ],
      },
      {
        id: 'box-office.desk-sale',
        version: 2,
        label: 'box-office.practice.desk-sale',
        summary: 'box-office.practice.desk-sale-summary',
        minutes: 10,
        needs: ['box-office', 'payments'],
        samples: ['core.tonight', 'payments.float', 'box-office.sold-house'],
        start: '/live/till',
        routes: ['/live/till'],
        // membership.card.check lets the till check a practice member's card; it means nothing while Membership is off.
        abilities: ['box-office.order.sell', 'box-office.order.take-payment', 'payments.session.open', 'payments.session.view', 'payments.attempt.attest', 'membership.card.check'],
        tasks: [
          { id: 'card-two', label: 'box-office.practice.card-two' },
          { id: 'reserve', label: 'box-office.practice.reserve' },
          { id: 'member-ticket', label: 'box-office.practice.member-ticket', when: 'memberTicket' },
        ],
      },
    ],
    'core.practice-sample': [{ id: 'box-office.sold-house', file: 'sold-house' }, { id: 'box-office.door-counts', file: 'door-counts' }],
    'core.practice-check': [{ id: 'box-office.door-scan', file: 'door-scan' }, { id: 'box-office.desk-sale', file: 'desk-sale' }],
    // Box office's part of the night report, when Front of house is on.
    'front-of-house.report-section': [{ id: 'box-office.attendance', file: 'attendance' }],
    // Who is coming to a performance needing help, for the duty manager's Needs tonight panel.
    'front-of-house.tonight-needs': [{ id: 'box-office.access', file: 'access' }],
    // Applying to the access scheme agrees to it: only the kinds of help and the seat, never a note,
    // and only to whoever is leading that night. The person can switch it off in My account. People
    // already on the scheme when it shipped have it switched on once and are told (Matt, 18 November 2026).
    'core.access-purpose': [{
      id: 'box-office.on-the-night',
      side: 'audience' as const,
      label: 'Front of house on the night',
      explanation: 'On the night of a performance you have tickets for, the duty manager can see what kind of help you need and where you are sitting, so the team can look after you. They never see your notes.',
      uses: 'all' as const,
      agreedOnApplying: true,
      onForExisting: 'box-office.on-the-night-switched-on',
    }],
    // Front of house's headline numbers for a performance, on the Tonight hub and the front of house board.
    'core.tonight-figure': [{ id: 'box-office.sold', file: 'sold' }, { id: 'box-office.unpaid', file: 'unpaid' }, { id: 'box-office.in', file: 'in' }, { id: 'box-office.inside', file: 'inside' }, { id: 'box-office.to-come', file: 'to-come' }, { id: 'box-office.left', file: 'left' }],
    // So a steward on shift for one of a booking's performances may open it (0009).
    'front-of-house.worked-at': [{ id: 'box-office.order', file: 'order' }],
    // BO-74: the door's figures for Festival's control and attendance, and the planners Box office tells itself.
    'festival.headcount': [{ id: 'box-office.door', file: 'door' }],
    'festival.told-elsewhere': [{ id: 'box-office.ticket-holders', file: 'ticket-holders' }],
    'festival.sheet-section': [{ id: 'box-office.door', file: 'door' }],
    'front-of-house.tonight-figure': [{ id: 'box-office.sold', file: 'sold' }, { id: 'box-office.unpaid', file: 'unpaid' }, { id: 'box-office.in', file: 'in' }, { id: 'box-office.to-come', file: 'to-come' }, { id: 'box-office.left', file: 'left' }],
    // Tonight's ticket sales and the next performances' seats, on the console home's grid.
    'core.home-figure': [{ id: 'box-office.sales', file: 'sales' }, { id: 'box-office.seats', file: 'seats' }],
    // The door, from the palette and the console home.
    'core.quick-action': [{ id: 'box-office.door', to: '/live/door', icon: 'i-lucide-scan-line', ability: 'box-office.ticket.admit', keywords: 'box-office.quick-actions.door.keywords', order: 20 }],
    // Its panel in the till: a reservation to take payment for, or tickets to sell at the desk.
    'payments.desk-basket': [{ id: 'box-office' }],
    // BO-75: a company's named guests get complimentary tickets.
    'companies.guest-issuer': [{ id: 'box-office', file: 'box-office' }],
    // Companies part 13: a company's asks are complimentary ticket requests like any other.
    'companies.comp-issuer': [{ id: 'box-office', file: 'box-office' }],
    // A performance with bookings is not cancelled, rescheduled or moved until someone decides what happens to them.
    'core.change-guard': [{ id: 'box-office' }],
    // N7: who booked, for a notice from Communications about a performance or a production.
    'communications.audience-source': [
      { id: 'box-office.ticket-holders-of-performance', file: 'ticket-holders-of-performance' },
      { id: 'box-office.ticket-holders-of-production', file: 'ticket-holders-of-production' },
      { id: 'box-office.waiting-list-of-performance', file: 'waiting-list-of-performance' },
    ],
    'core.change-impact': [{ id: 'box-office' }],
    // The booking button on the public pages: on sale, a few left, sold out, not yet, or closed.
    'core.booking-action': [{ id: 'box-office' }],
    'core.navigation-area': [{ id: 'box-office.orders', group: 'box-office', icon: 'i-lucide-receipt', order: 20 }],
    'core.navigation': [
      { id: 'box-office.sell', menu: 'console', group: 'box-office', section: 'everyday', to: '/console/box-office/sell', icon: 'i-lucide-ticket', ability: 'box-office.order.view', order: 10 },
      { id: 'box-office.orders', menu: 'console', area: 'box-office.orders', group: 'box-office', section: 'everyday', to: '/console/box-office/orders', icon: 'i-lucide-receipt', ability: 'box-office.order.view', order: 20 },
      { id: 'box-office.performances', menu: 'console', unlistedFor: 'core.productions', group: 'box-office', section: 'everyday', to: '/console/box-office/performances', icon: 'i-lucide-calendar', ability: 'box-office.performance.manage', order: 30 },
      { id: 'box-office.reports', menu: 'console', unlisted: true, area: 'box-office.orders', group: 'box-office', section: 'everyday', to: '/console/box-office/reports/sales', icon: 'i-lucide-chart-column', ability: 'box-office.report.view', order: 38 },
      { id: 'box-office.passes', menu: 'console', group: 'box-office', section: 'everyday', to: '/console/box-office/passes', icon: 'i-lucide-id-card', ability: 'box-office.pass.manage', order: 37 },
      { id: 'box-office.comps', menu: 'console', group: 'box-office', section: 'everyday', to: '/console/box-office/comps', icon: 'i-lucide-gift', ability: 'box-office.comp.request', order: 35, count: 'box-office.comps-waiting' },
      // The door in live mode: the camera reads tickets one after another (Matt's option B, 2026-11-17).
      { id: 'box-office.door', menu: 'live', to: '/live/door', icon: 'i-lucide-scan-qr-code', ability: 'box-office.ticket.admit', order: 15 },
      { id: 'box-office.ticket-types', menu: 'admin', group: 'modules', to: '/admin/modules/box-office/ticket-types', icon: 'i-lucide-tags', ability: 'box-office.pricing.manage', order: 40, settingsIn: ['box-office.performances'] },
      // The person's own bookings, in My account (C3).
      { id: 'box-office.mine', menu: 'account', group: 'theatre', to: '/account/tickets', icon: 'i-lucide-ticket', ability: 'signed-in', order: 30 },
      // The person's own passes, beside their tickets.
      { id: 'box-office.my-passes', menu: 'account', group: 'theatre', to: '/account/passes', icon: 'i-lucide-id-card', ability: 'signed-in', order: 31, count: 'box-office.my-passes', hideEmpty: true },
      { id: 'box-office.ticket-presets', menu: 'admin', group: 'modules', to: '/admin/modules/box-office/ticket-presets', icon: 'i-lucide-ticket', ability: 'box-office.pricing.manage', order: 41, settingsIn: ['box-office.performances'] },
      // Each space's seating layouts and wheelchair spaces, beside Venues in the programme's settings (decision 10).
      { id: 'box-office.seating-layouts', menu: 'admin', group: 'modules', to: '/admin/modules/box-office/seating-layouts', icon: 'i-lucide-armchair', ability: 'box-office.pricing.manage', order: 42, settingsIn: ['programme', 'box-office.performances'] },
    ],
    // Your next visit, first among the cards on My account's overview.
    'core.account-section': [
      { id: 'box-office.mine', target: 'account' as const, side: 'audience' as const, ability: 'signed-in', component: 'BoxOfficeNextVisit', order: 30, to: '/account/tickets', icon: 'i-lucide-ticket' },
    ],
    // Ticket money is owed to the audience until the performance has taken place.
    'finance.system-account': [
      { id: 'deferred-ticket-income', name: 'Deferred ticket income', kind: 'liability' },
      { id: 'ticket-income', name: 'Ticket income', kind: 'income' },
      // What is paid for a pass, counted when it is paid and not shared between performances.
      { id: 'pass-income', name: 'Pass income', kind: 'income' },
      // What is kept of a ticket's price when it is cancelled and refunded less the fee.
      { id: 'booking-fee-income', name: 'Booking fee income', kind: 'income' },
    ],
    'core.record-resolver': [{ id: 'box-office.comp-request', file: 'comp-request' }, { id: 'box-office.order', file: 'order' }],
    // Orders found by reference or buyer in the command palette.
    'core.search-source': [{ id: 'box-office.orders', record: 'box-office.order', ability: 'box-office.order.view', route: '/api/box-office/search', shells: ['console'] }],
    // The Tickets section of a production's Dates tab, and its fact (show walkthrough, decision 1; UI-46).
    'core.record-tab': [
      { id: 'box-office.production', record: 'core.production', ability: 'box-office.performance.manage', component: 'BoxOfficeProductionTickets', order: 10, within: 'dates' },
      { id: 'box-office.account', record: 'core.account', ability: 'box-office.order.view', component: 'BoxOfficeAccountTab', order: 20 },
      // UI-48: the night's sales and its door, as tabs on the performance's own page.
      { id: 'box-office.performance', record: 'core.performance', ability: 'box-office.performance.manage', onRecord: true, component: 'BoxOfficePerformanceTickets', order: 10 },
      { id: 'box-office.door', record: 'core.performance', ability: 'box-office.ticket.admit', onRecord: true, component: 'BoxOfficePerformanceDoor', order: 15 },
    ],
    'core.record-fact': [{ id: 'box-office.production-tickets', record: 'core.production', ability: 'box-office.performance.manage', component: 'BoxOfficeProductionTicketsFact', order: 10 }],
    // Comps requests waiting for a decision, on the console home of whoever may decide them.
    'core.count': [{ id: 'box-office.comps-waiting', file: 'comps-waiting' }, { id: 'box-office.my-passes', file: 'my-passes' }],
    'core.upcoming': [{ id: 'box-office.tickets', file: 'tickets' }],
    'core.home-card': [{ id: 'box-office.comps', home: 'console', ability: 'box-office.comp.approve', component: 'BoxOfficeCompsCard', urgency: 'today', count: 'box-office.comps-waiting' }],
    'core.vocabulary': [{
      id: 'box-office.comp-reason',
      label: 'Reasons for complimentary tickets',
      terms: [
        { slug: 'cast', label: 'Cast' },
        { slug: 'crew', label: 'Crew' },
        // Directors, producers and the rest of the team who are neither on stage nor crewing.
        { slug: 'production-team', label: 'Production team' },
        { slug: 'press', label: 'Press' },
        { slug: 'reviewer', label: 'Reviewer' },
        { slug: 'sponsor', label: 'Sponsor' },
        { slug: 'other', label: 'Other' },
      ],
    }, {
      id: 'box-office.override-reason',
      label: 'Reasons for admitting anyway',
      terms: [
        { slug: 'membership-shown', label: 'Membership shown in person' },
        { slug: 'proof-shown', label: 'Proof shown in person' },
        { slug: 'manager-decision', label: 'Manager\'s decision' },
        { slug: 'other', label: 'Other' },
      ],
    }, {
      id: 'box-office.headcount-correction',
      label: 'Reasons for correcting a door count',
      terms: [
        { slug: 'counted-twice', label: 'Counted twice' },
        { slug: 'wrong-button', label: 'Pressed the wrong button' },
        { slug: 'wrong-performance', label: 'Counted on the wrong performance' },
        { slug: 'other', label: 'Other' },
      ],
    }, {
      id: 'box-office.cancellation-reason',
      label: 'Reasons for cancelling tickets',
      terms: [
        { slug: 'illness', label: 'Illness' },
        { slug: 'cannot-attend', label: 'Cannot attend' },
        { slug: 'booked-in-error', label: 'Booked in error' },
        { slug: 'other', label: 'Other' },
      ],
    }],
    // Ticket money still deferred for a performance that has taken place holds up closing its period.
    'finance.period-close-check': [
      { id: 'box-office.unrecognised-income', file: 'unrecognised-income' },
    ],
    // Messages to buyers. Each is about a booking the person made, so none can be switched off.
    'core.notification-type': [{
      // A pass bought with a booking: its code, which is what makes its reservations.
      id: 'box-office.pass-issued',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      lane: 'prompt' as const,
      // The code makes reservations for whoever has it, so it is sealed.
      variables: { pass: 'text' as const, price: 'text' as const, code: 'sealed' as const, paid: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your {{ pass }} for {{ theatre }}',
          body: 'Here is your **{{ pass }}** ({{ price }}).\n\nYour pass code is **{{ code }}**\n\n{{ qr code }}\n\n{{ paid }}\n\nThe pass gives you one entry at each performance it covers. You still need to reserve: choose a performance on our website and add the pass with this code, or give the code at the box office. On the night, show your ticket or this pass code at the door.\n\nAlready have tickets for other shows this pass covers? Use your pass for them from Your passes, in your account.',
        },
      },
    }, {
      // Tickets someone already had are now covered by their pass (Matt, 19 November).
      id: 'box-office.pass-covered',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      lane: 'prompt' as const,
      variables: { pass: 'text' as const, tickets: 'text' as const, reference: 'text' as const, money: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your {{ pass }} now covers booking {{ reference }}',
          body: 'Your **{{ pass }}** now covers {{ tickets }}, on booking {{ reference }}.\n\nYour seat and your ticket have not changed.\n\n{{ money }}',
        },
      },
    }, {
      // Once, to each person already on the access scheme when on-the-night sharing was switched on
      // for them. A notice about their own data, so nobody can unsubscribe from it.
      id: 'box-office.on-the-night-switched-on',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      lane: 'bulk' as const,
      variables: {},
      link: '/account/access',
      wording: {
        'en-GB': {
          subject: 'The duty manager can now see the help you need',
          body: 'On the night of a performance you have tickets for, {{ theatre }} now shows the duty manager which kinds of help you have asked for on the access scheme, and where you are sitting, so the team can be ready for you. They never see your notes.\n\nWe have switched this on for you. You can switch it off at any time in your account.',
          action: 'Open my account',
        },
      },
    }, {
      // Not in the specification's list: the step that proves the address before seats are kept.
      id: 'box-office.reservation-confirm',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      lane: 'prompt' as const,
      variables: { link: 'sealed' as const, show: 'text' as const, when: 'text' as const, until: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Confirm your reservation at {{ theatre }}',
          body: 'You asked to reserve tickets for **{{ show }}**, {{ when }}.\n\n[Confirm my reservation]({{ link }})\n\nYour seats are held until {{ until }}. They are not reserved until you press the link. If you did not ask for this, you can ignore this email and the seats will go back on sale.',
        },
      },
    }, {
      id: 'box-office.order-reserved',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      lane: 'prompt' as const,
      // The box office code finds the order and the link changes it, so both are sealed.
      variables: { reference: 'text' as const, show: 'text' as const, when: 'text' as const, where: 'text' as const, doors: 'text' as const, access: 'text' as const, latecomers: 'text' as const, tickets: 'text' as const, amountDue: 'text' as const, deskCode: 'sealed' as const, link: 'sealed' as const },
      wording: {
        'en-GB': {
          subject: 'Reserved: {{ show }}, {{ when }}',
          body: 'Your tickets are reserved. Nothing has been paid yet: you pay at the box office when you arrive.\n\n**{{ show }}**, {{ when }}\n\n{{ where }}. Doors open at {{ doors }}.\n\n{{ access }}\n\n{{ latecomers }}\n\nTickets: {{ tickets }}\n\nTo pay on arrival: **{{ amountDue }}**\n\nBooking reference: **{{ reference }}**\n\nBox office code: **{{ deskCode }}**\n\n{{ qr deskCode }}\n\nShow this code at the box office or the bar to pay. It is not a ticket: once you have paid, your tickets come by email.\n\n[Show my reservation]({{ link }})\n\nIf you cannot come, or need fewer tickets, you can let them go there so somebody else can have them.\n\nThis link works until the reservation is paid for. Once you have paid, your tickets come with a new one.',
        },
      },
    }, {
      id: 'box-office.order-reserved-guest',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      lane: 'prompt' as const,
      // The reservation for a buyer who has never signed in: the same, with core's link that opens their account.
      variables: { reference: 'text' as const, show: 'text' as const, when: 'text' as const, where: 'text' as const, doors: 'text' as const, access: 'text' as const, latecomers: 'text' as const, tickets: 'text' as const, amountDue: 'text' as const, deskCode: 'sealed' as const, link: 'sealed' as const, account: 'sealed' as const },
      wording: {
        'en-GB': {
          subject: 'Reserved: {{ show }}, {{ when }}',
          body: 'Your tickets are reserved. Nothing has been paid yet: you pay at the box office when you arrive.\n\n**{{ show }}**, {{ when }}\n\n{{ where }}. Doors open at {{ doors }}.\n\n{{ access }}\n\n{{ latecomers }}\n\nTickets: {{ tickets }}\n\nTo pay on arrival: **{{ amountDue }}**\n\nBooking reference: **{{ reference }}**\n\nBox office code: **{{ deskCode }}**\n\n{{ qr deskCode }}\n\nShow this code at the box office or the bar to pay. It is not a ticket: once you have paid, your tickets come by email.\n\n[Show my reservation]({{ link }})\n\nIf you cannot come, or need fewer tickets, you can let them go there so somebody else can have them.\n\nThis link works until the reservation is paid for. Once you have paid, your tickets come with a new one.\n\nWant to see all your bookings in one place? [Open your account]({{ account }}). There is no password: the link signs you in, once, and works until you first sign in.',
        },
      },
    }, {
      id: 'box-office.reservation-released',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { reference: 'text' as const, show: 'text' as const, when: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your reservation has been released: {{ show }}, {{ when }}',
          body: 'Your reservation **{{ reference }}** for **{{ show }}**, {{ when }}, was not paid for in time, so the seats have gone back on sale. Nothing was charged.\n\nWe have kept your booking. If you still come, show your booking reference at the box office: if seats are still free, we will seat you and you pay then.',
        },
      },
    }, {
      // Companies part 13 (CO-49): the contact who asked for a company, once an approver decides.
      id: 'box-office.company-comps-issued',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { company: 'text' as const, tickets: 'text' as const, forName: 'text' as const, show: 'text' as const, when: 'text' as const },
      link: '/account/companies',
      wording: {
        'en-GB': {
          subject: 'Complimentary tickets approved: {{ show }}',
          body: 'The box office at {{ theatre }} has approved the request for **{{ company }}**: {{ tickets }} for **{{ forName }}**, for **{{ show }}**, {{ when }}.\n\nThe tickets have been emailed to {{ forName }}.',
          action: 'Open Your companies',
        },
      },
    }, {
      id: 'box-office.company-comps-declined',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { company: 'text' as const, tickets: 'text' as const, forName: 'text' as const, show: 'text' as const, when: 'text' as const },
      link: '/account/companies',
      wording: {
        'en-GB': {
          subject: 'Complimentary tickets not given: {{ show }}',
          body: 'The box office at {{ theatre }} has declined the request for **{{ company }}**: {{ tickets }} for **{{ forName }}**, for **{{ show }}**, {{ when }}.\n\nNo tickets have been sent. If you would like to know why, get in touch with the box office.',
          action: 'Open Your companies',
        },
      },
    }, {
      // To the address on a waiting-list place (BO-60, BO-61), through notifyAddress: a place has no account.
      id: 'box-office.waiting-list-joined',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      lane: 'prompt' as const,
      variables: { show: 'text' as const, when: 'text' as const, seats: 'text' as const, offerFor: 'text' as const, leave: 'sealed' as const },
      wording: {
        'en-GB': {
          subject: 'You are on the waiting list: {{ show }}, {{ when }}',
          body: 'You are on the waiting list for **{{ show }}**, {{ when }}, for {{ seats }}.\n\nIf seats come back, we offer them to the people waiting in the order they joined. When it is your turn we email you, and the seats are held for you for {{ offerFor }}.\n\nThere is nothing to pay unless you take the seats.\n\n[Leave the waiting list]({{ leave }})',
        },
      },
    }, {
      id: 'box-office.waiting-list-offer',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      lane: 'prompt' as const,
      // The link holds the seats for whoever has it, so it is sealed.
      variables: { show: 'text' as const, when: 'text' as const, seats: 'text' as const, until: 'text' as const, link: 'sealed' as const },
      wording: {
        'en-GB': {
          subject: 'Seats for you: {{ show }}, {{ when }}',
          body: 'Good news: seats have come back for **{{ show }}**, {{ when }}.\n\nWe are holding {{ seats }} for you until **{{ until }}**.\n\n[Book the seats]({{ link }})\n\nIf you do not book them by then, they go to the next person waiting. If you no longer want them, you need do nothing.',
        },
      },
    }, {
      id: 'box-office.order-confirmed',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      lane: 'prompt' as const,
      // The link shows the tickets and changes the booking, so it is sealed. `booking` is the reference as a
      // QR code, admitting everyone on it in one scan as a typed reference does; drawn for two or more tickets.
      variables: { reference: 'text' as const, show: 'text' as const, when: 'text' as const, where: 'text' as const, doors: 'text' as const, access: 'text' as const, latecomers: 'text' as const, tickets: 'text' as const, gifts: 'text' as const, paid: 'text' as const, numbers: 'text' as const, codes: 'sealed' as const, booking: 'text' as const, link: 'sealed' as const },
      wording: {
        'en-GB': {
          subject: 'Your tickets: {{ show }}, {{ when }}',
          body: 'You are booked.\n\n**{{ show }}**, {{ when }}\n\n{{ qr booking }}\n\n{{ where }}. Doors open at {{ doors }}.\n\n{{ access }}\n\n{{ latecomers }}\n\nTickets: {{ tickets }}\n\n{{ gifts }}\n\nTotal: **{{ paid }}**\n\nBooking reference: **{{ reference }}**\n\n[Show my tickets]({{ link }})\n\nEach ticket also has a code of its own, to be scanned at the door. The codes are on that page: open it on your phone when you arrive, or print it.\n\n{{ qr codes }}\n\nTicket numbers: {{ numbers }}\n\nAnyone with the link can use the tickets, so only pass this email on to the people you are bringing.',
        },
      },
    }, {
      id: 'box-office.order-confirmed-guest',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      lane: 'prompt' as const,
      // The confirmation for a buyer who has never signed in: the same, with core's link that opens their account.
      variables: { reference: 'text' as const, show: 'text' as const, when: 'text' as const, where: 'text' as const, doors: 'text' as const, access: 'text' as const, latecomers: 'text' as const, tickets: 'text' as const, gifts: 'text' as const, paid: 'text' as const, numbers: 'text' as const, codes: 'sealed' as const, booking: 'text' as const, link: 'sealed' as const, account: 'sealed' as const },
      wording: {
        'en-GB': {
          subject: 'Your tickets: {{ show }}, {{ when }}',
          body: 'You are booked.\n\n**{{ show }}**, {{ when }}\n\n{{ qr booking }}\n\n{{ where }}. Doors open at {{ doors }}.\n\n{{ access }}\n\n{{ latecomers }}\n\nTickets: {{ tickets }}\n\n{{ gifts }}\n\nTotal: **{{ paid }}**\n\nBooking reference: **{{ reference }}**\n\n[Show my tickets]({{ link }})\n\nEach ticket also has a code of its own, to be scanned at the door. The codes are on that page: open it on your phone when you arrive, or print it.\n\n{{ qr codes }}\n\nTicket numbers: {{ numbers }}\n\nAnyone with the link can use the tickets, so only pass this email on to the people you are bringing.\n\nWant to see all your bookings in one place? [Open your account]({{ account }}). There is no password: the link signs you in, once, and works until you first sign in.',
        },
      },
    }, {
      id: 'box-office.order-exchanged',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      lane: 'prompt' as const,
      // The link shows the new tickets, whose codes let their holder in, so it is sealed.
      variables: { reference: 'text' as const, was: 'text' as const, now: 'text' as const, money: 'text' as const, next: 'text' as const, link: 'sealed' as const },
      wording: {
        'en-GB': {
          subject: 'Your tickets have been exchanged: {{ reference }}',
          body: 'We have exchanged tickets on booking **{{ reference }}**.\n\nWas: {{ was }}\n\nNow: **{{ now }}**\n\n{{ money }}\n\n{{ next }}\n\n[Show my booking]({{ link }})',
        },
      },
    }, {
      id: 'box-office.order-cancelled',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { reference: 'text' as const, show: 'text' as const, when: 'text' as const, cancelled: 'text' as const, remaining: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Tickets cancelled: {{ show }}, {{ when }}',
          body: 'We have cancelled {{ cancelled }} on booking **{{ reference }}** for **{{ show }}**, {{ when }}.\n\n{{ remaining }}',
        },
      },
    }, {
      // A performance cancelled, rescheduled or moved, where the decision was to cancel the bookings.
      id: 'box-office.performance-cancelled',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      lane: 'prompt' as const,
      variables: { reference: 'text' as const, show: 'text' as const, when: 'text' as const, what: 'text' as const, money: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Booking cancelled: {{ show }}, {{ when }}',
          body: 'We are sorry: **{{ show }}**, {{ when }}, {{ what }}.\n\n{{ money }}\n\nBooking reference: **{{ reference }}**',
        },
      },
    }, {
      // A performance rescheduled or moved with the bookings kept, or cancelled with an exchange offered.
      id: 'box-office.performance-changed',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      lane: 'prompt' as const,
      variables: { reference: 'text' as const, show: 'text' as const, what: 'text' as const, now: 'text' as const, next: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'A change to {{ show }}',
          body: '**{{ show }}** {{ what }}.\n\n{{ now }}\n\n{{ next }}\n\nBooking reference: **{{ reference }}**',
        },
      },
    }, {
      // Staging effects, or a depicted content warning, added to a show someone has already booked (C-57).
      id: 'box-office.guidance-added',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      lane: 'prompt' as const,
      variables: { reference: 'text' as const, show: 'text' as const, what: 'text' as const, pageUrl: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Something to know before you see {{ show }}',
          body: 'We have added information about **{{ show }}** that you may want to read before you come.\n\n{{ what }}\n\n[Read it on the show\'s page]({{ pageUrl }})\n\nNothing is needed from you. If you cannot come now, contact the box office to exchange your tickets or to have them refunded.\n\nBooking reference: **{{ reference }}**',
        },
      },
    }],
  },

  presets: {
    'small-venue': { settings: { 'box-office.cancellations.by-buyer': true, 'box-office.orders.desk-seat-cap': 60 } },
    'student-society': { settings: { 'box-office.comps.per-performance': 10 } },
  },
})
