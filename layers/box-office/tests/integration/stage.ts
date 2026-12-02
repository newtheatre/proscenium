// Shared set-up for the box office tests: a scheduled performance in the core, made through the
// core's own routes, and a house set up for sale through Box office's.
import { expect } from 'vitest'
import { changeSetting, createUnit, newId, wordsFrom } from '#kit'
import catalogue from '../../i18n/en-GB.json'
import { resetRateLimits } from '#kit/ratelimit'
import createProduction from '../../../core/server/api/core/productions/index.post'
import addPerformance from '../../../core/server/api/core/productions/[id]/performances/index.post'
import schedulePerformance from '../../../core/server/api/core/performances/[id]/schedule.post'
import createVenue from '../../../core/server/api/core/venues/index.post'
import ticketTypesPost from '../../server/api/box-office/ticket-types/index.post'
import ticketTypesGet from '../../server/api/box-office/ticket-types/index.get'
import bandsPost from '../../server/api/box-office/productions/[id]/bands/index.post'
import bandsGet from '../../server/api/box-office/productions/[id]/bands/index.get'
import productionTickets from '../../server/api/box-office/productions/[id]/tickets/index.get'
import bandPatch from '../../server/api/box-office/productions/[id]/bands/[bandId].patch'
import bandDelete from '../../server/api/box-office/productions/[id]/bands/[bandId].delete'
import pricesPost from '../../server/api/box-office/productions/[id]/prices.post'
import pricesCancelScheduled from '../../server/api/box-office/productions/[id]/prices/cancel-scheduled.post'
import salesPut from '../../server/api/box-office/performances/[id]/sales/index.put'
import salesGet from '../../server/api/box-office/performances/[id]/sales/index.get'
import openPost from '../../server/api/box-office/performances/[id]/sales/open.post'
import pausePost from '../../server/api/box-office/performances/[id]/sales/pause.post'
import scanPost from '../../server/api/box-office/performances/[id]/scan.post'
import availabilityGet from '../../server/api/box-office/availability/[id].get'
import basketsPost from '../../server/api/box-office/baskets/index.post'
import basketGet from '../../server/api/box-office/baskets/[id]/index.get'
import reservePost from '../../server/api/box-office/baskets/[id]/reserve.post'
import checkoutPost from '../../server/api/box-office/baskets/[id]/checkout.post'
import payPost from '../../server/api/box-office/baskets/[id]/pay.post'
import checkPost from '../../server/api/box-office/baskets/[id]/check.post'
import extendPost from '../../server/api/box-office/baskets/[id]/extend.post'
import extrasGet from '../../server/api/box-office/baskets/[id]/extras/index.get'
import extrasSummaryPost from '../../server/api/box-office/baskets/[id]/extras/summary.post'
import basketReleasePost from '../../server/api/box-office/baskets/[id]/release.post'
import confirmPost from '../../server/api/box-office/reservations/confirm.post'
import confirmGet from '../../server/api/box-office/reservations/confirm.get'
import releasePost from '../../server/api/box-office/orders/[id]/release.post'
import keepPost from '../../server/api/box-office/orders/[id]/keep.post'
import orderLinkGet from '../../server/api/box-office/orders/link/index.get'
import cancelPost from '../../server/api/box-office/orders/[id]/cancel.post'
import assignPost from '../../server/api/box-office/orders/[id]/assign.post'
import compLinesPost from '../../server/api/box-office/orders/[id]/comp-lines.post'
import confirmFreePost from '../../server/api/box-office/orders/[id]/confirm-free.post'
import accountGet from '../../server/api/box-office/accounts/[id]/index.get'
import amendPost from '../../server/api/box-office/orders/[id]/amend.post'
import compPost from '../../server/api/box-office/orders/[id]/comp.post'
import splitPost from '../../server/api/box-office/orders/[id]/split.post'
import performancesGet from '../../server/api/box-office/performances/index.get'
import doorGet from '../../server/api/box-office/performances/[id]/door.get'
import doorAdmit from '../../server/api/box-office/performances/[id]/door/admit.post'
import doorOverride from '../../server/api/box-office/performances/[id]/door/override.post'
import copyPost from '../../server/api/box-office/performances/[id]/sales/copy.post'
import copySources from '../../server/api/box-office/performances/[id]/sales/sources.get'
import headcountGet from '../../server/api/box-office/performances/[id]/headcount.get'
import headcountTaps from '../../server/api/box-office/performances/[id]/headcount/taps.post'
import headcountCorrect from '../../server/api/box-office/performances/[id]/headcount/correct.post'
import doorSummary from '../../server/api/box-office/performances/[id]/door/summary.get'
import doorOfflineGet from '../../server/api/box-office/performances/[id]/door/offline.get'
import doorOfflinePost from '../../server/api/box-office/performances/[id]/door/offline.post'
import doorTonight from '../../server/api/box-office/door/tonight.get'
import liveTonight from '../../../core/server/api/core/live/tonight.get'
import productionsLookup from '../../server/api/box-office/productions/lookup.get'
import performancesLookup from '../../server/api/box-office/performances/lookup.get'
import ordersGet from '../../server/api/box-office/orders/index.get'
import orderGet from '../../server/api/box-office/orders/[id]/index.get'
import deskOrdersGet from '../../server/api/box-office/desk/orders.get'
import deskSoldGet from '../../server/api/box-office/desk/sold.get'
import deskIssuePost from '../../server/api/box-office/desk/issue.post'
import deskReservePost from '../../server/api/box-office/desk/reserve.post'
import deskPassGet from '../../server/api/box-office/desk/pass.get'
import deskPassesGet from '../../server/api/box-office/desk/passes.get'
import deskCoversGet from '../../server/api/box-office/desk/covers.get'
import passTypesPost from '../../server/api/box-office/pass-types/index.post'
import deskSendPost from '../../server/api/box-office/desk/orders/[id]/send.post'
import deskTicketsGet from '../../server/api/box-office/desk/orders/[id]/tickets.get'
import deskPerformancesGet from '../../server/api/box-office/desk/performances.get'
import deskBuyersGet from '../../server/api/box-office/desk/buyers.get'
import deskHoldGet from '../../server/api/box-office/desk/holds/[holdId].get'
import holdsGet from '../../server/api/box-office/performances/[id]/holds/index.get'
import holdsPost from '../../server/api/box-office/performances/[id]/holds/index.post'
import holdPatch from '../../server/api/box-office/performances/[id]/holds/[holdId]/index.patch'
import holdReleasePost from '../../server/api/box-office/performances/[id]/holds/[holdId]/release.post'
import tillSalePost from '../../../payments/server/api/payments/till/sale.post'
import tillSessionPost from '../../../payments/server/api/payments/till/session.post'
import sessionGet from '../../../payments/server/api/payments/session.get'
import intentCancelPost from '../../../payments/server/api/payments/intents/[id]/cancel.post'
import tillSummaryPost from '../../../payments/server/api/payments/till/summary.post'
import tillDiscountsGet from '../../../payments/server/api/payments/till/discounts.get'
import homeGet from '../../../core/server/api/core/home.get'
import orderCancelPost from '../../server/api/box-office/orders/link/cancel.post'
import orderAccountPost from '../../server/api/box-office/orders/link/account.post'
import orderExchangePost from '../../server/api/box-office/orders/link/exchange/index.post'
import orderExchangePayPost from '../../server/api/box-office/orders/link/exchange/pay.post'
import orderExchangeCheckPost from '../../server/api/box-office/orders/link/exchange/check.post'
import exchangePost from '../../server/api/box-office/orders/[id]/exchange.post'
import reportsSalesGet from '../../server/api/box-office/reports/sales.get'
import reportsSalesCsv from '../../server/api/box-office/reports/sales.csv.get'
import changeGet from '../../server/api/box-office/performances/[id]/change/index.get'
import changePost from '../../server/api/box-office/performances/[id]/change/[kind].post'
import corePerformancePatch from '../../../core/server/api/core/performances/[id]/index.patch'
import corePerformanceCancel from '../../../core/server/api/core/performances/[id]/cancel.post'
import corePerformanceImpact from '../../../core/server/api/core/performances/[id]/impact.get'
import compsGet from '../../server/api/box-office/comps/index.get'
import compsPost from '../../server/api/box-office/comps/index.post'
import compApprove from '../../server/api/box-office/comps/[id]/approve.post'
import compDecline from '../../server/api/box-office/comps/[id]/decline.post'
import compWithdraw from '../../server/api/box-office/comps/[id]/withdraw.post'
import bookGet from '../../server/api/box-office/book/performances/[id].get'
import publishProduction from '../../../core/server/api/core/productions/[id]/publish.post'
import setProductionEffects from '../../../core/server/api/core/productions/[id]/effects.put'
import setProductionAdvisories from '../../../core/server/api/core/productions/[id]/advisories.put'
import editProduction from '../../../core/server/api/core/productions/[id]/index.patch'
import copyToRunPost from '../../server/api/box-office/performances/[id]/sales/copy-to-run.post'
import runSeatsPut from '../../server/api/box-office/productions/[id]/sales/seats.put'
import openRunPost from '../../server/api/box-office/productions/[id]/sales/open.post'
import waitingListJoin from '../../server/api/box-office/book/performances/[id]/waiting-list.post'
import waitingListOpenGet from '../../server/api/box-office/book/performances/[id]/waiting-list.get'
import waitingOfferPost from '../../server/api/box-office/waiting-list/offer/index.post'
import waitingAcceptPost from '../../server/api/box-office/waiting-list/offer/accept.post'
import waitingPlacePost from '../../server/api/box-office/waiting-list/place.post'
import waitingLeavePost from '../../server/api/box-office/waiting-list/leave.post'
import waitingQueueGet from '../../server/api/box-office/performances/[id]/waiting-list.get'
import waitingOfferByHand from '../../server/api/box-office/performances/[id]/waiting-list/[entryId]/offer.post'
import { createBasket, type Basket, type BasketLineInput } from '../../server/baskets'
import { call, env, inContext, person, rows, saveKey, server, setModule } from '../../../../tests/integration/helpers'

export const NOV_16 = Date.UTC(2026, 10, 16, 12)
/** The module's own catalogue, for checking the words a message carries. */
export const say = wordsFrom(catalogue)

export const handle = server({
  'POST /api/core/productions': createProduction,
  'POST /api/core/productions/:id/performances': addPerformance,
  'POST /api/core/performances/:id/schedule': schedulePerformance,
  'POST /api/core/venues': createVenue,
  'POST /api/box-office/ticket-types': ticketTypesPost,
  'GET /api/box-office/ticket-types': ticketTypesGet,
  'POST /api/box-office/productions/:id/bands': bandsPost,
  'GET /api/box-office/productions/:id/bands': bandsGet,
  'GET /api/box-office/productions/:id/tickets': productionTickets,
  'PATCH /api/box-office/productions/:id/bands/:bandId': bandPatch,
  'DELETE /api/box-office/productions/:id/bands/:bandId': bandDelete,
  'POST /api/box-office/productions/:id/prices': pricesPost,
  'POST /api/box-office/productions/:id/prices/cancel-scheduled': pricesCancelScheduled,
  'PUT /api/box-office/performances/:id/sales': salesPut,
  'GET /api/box-office/performances/:id/sales': salesGet,
  'POST /api/box-office/performances/:id/sales/open': openPost,
  'POST /api/box-office/performances/:id/sales/pause': pausePost,
  'POST /api/box-office/performances/:id/scan': scanPost,
  'GET /api/box-office/availability/:id': availabilityGet,
  'POST /api/box-office/baskets': basketsPost,
  'GET /api/box-office/baskets/:id': basketGet,
  'POST /api/box-office/baskets/:id/reserve': reservePost,
  'POST /api/box-office/baskets/:id/checkout': checkoutPost,
  'POST /api/box-office/baskets/:id/pay': payPost,
  'POST /api/box-office/baskets/:id/check': checkPost,
  'GET /api/box-office/baskets/:id/extras': extrasGet,
  'POST /api/box-office/baskets/:id/extras/summary': extrasSummaryPost,
  'POST /api/box-office/baskets/:id/release': basketReleasePost,
  'POST /api/box-office/reservations/confirm': confirmPost,
  'GET /api/box-office/reservations/confirm': confirmGet,
  'GET /api/box-office/orders/link': orderLinkGet,
  'GET /api/box-office/orders': ordersGet,
  'GET /api/box-office/performances': performancesGet,
  'GET /api/box-office/performances/:id/door': doorGet,
  'POST /api/box-office/performances/:id/door/admit': doorAdmit,
  'GET /api/box-office/performances/:id/door/offline': doorOfflineGet,
  'POST /api/box-office/performances/:id/door/offline': doorOfflinePost,
  'POST /api/box-office/performances/:id/door/override': doorOverride,
  'POST /api/box-office/performances/:id/sales/copy': copyPost,
  'POST /api/box-office/performances/:id/sales/copy-to-run': copyToRunPost,
  'POST /api/box-office/productions/:id/sales/open': openRunPost,
  'PUT /api/box-office/productions/:id/sales/seats': runSeatsPut,
  'GET /api/box-office/performances/:id/sales/sources': copySources,
  'GET /api/box-office/performances/:id/door/summary': doorSummary,
  'GET /api/box-office/performances/:id/headcount': headcountGet,
  'POST /api/box-office/performances/:id/headcount/taps': headcountTaps,
  'POST /api/box-office/performances/:id/headcount/correct': headcountCorrect,
  'GET /api/box-office/door/tonight': doorTonight,
  'GET /api/core/live/tonight': liveTonight,
  'GET /api/box-office/productions/lookup': productionsLookup,
  'GET /api/box-office/performances/lookup': performancesLookup,
  'GET /api/box-office/orders/:id': orderGet,
  'POST /api/box-office/orders/:id/release': releasePost,
  'POST /api/box-office/orders/:id/keep': keepPost,
  'POST /api/box-office/orders/link/cancel': orderCancelPost,
  'POST /api/box-office/orders/link/account': orderAccountPost,
  'POST /api/box-office/orders/link/exchange': orderExchangePost,
  'POST /api/box-office/orders/link/exchange/pay': orderExchangePayPost,
  'POST /api/box-office/orders/link/exchange/check': orderExchangeCheckPost,
  'POST /api/box-office/orders/:id/cancel': cancelPost,
  'POST /api/box-office/orders/:id/assign': assignPost,
  'POST /api/box-office/orders/:id/comp-lines': compLinesPost,
  'POST /api/box-office/orders/:id/confirm-free': confirmFreePost,
  'GET /api/box-office/accounts/:id': accountGet,
  'POST /api/box-office/orders/:id/amend': amendPost,
  'POST /api/box-office/orders/:id/comp': compPost,
  'POST /api/box-office/orders/:id/split': splitPost,
  'GET /api/box-office/desk/orders': deskOrdersGet,
  'GET /api/box-office/desk/sold': deskSoldGet,
  'POST /api/box-office/desk/issue': deskIssuePost,
  'POST /api/box-office/desk/reserve': deskReservePost,
  'GET /api/box-office/desk/pass': deskPassGet,
  'GET /api/box-office/desk/passes': deskPassesGet,
  'GET /api/box-office/desk/covers': deskCoversGet,
  'POST /api/box-office/pass-types': passTypesPost,
  'POST /api/box-office/desk/orders/:id/send': deskSendPost,
  'GET /api/box-office/desk/orders/:id/tickets': deskTicketsGet,
  'GET /api/box-office/desk/performances': deskPerformancesGet,
  'GET /api/box-office/desk/buyers': deskBuyersGet,
  'GET /api/box-office/desk/holds/:holdId': deskHoldGet,
  'GET /api/box-office/performances/:id/holds': holdsGet,
  'POST /api/box-office/performances/:id/holds': holdsPost,
  'PATCH /api/box-office/performances/:id/holds/:holdId': holdPatch,
  'POST /api/box-office/performances/:id/holds/:holdId/release': holdReleasePost,
  'POST /api/box-office/orders/:id/exchange': exchangePost,
  'GET /api/box-office/reports/sales': reportsSalesGet,
  'GET /api/box-office/reports/sales.csv': reportsSalesCsv,
  'GET /api/box-office/performances/:id/change': changeGet,
  'POST /api/box-office/performances/:id/change/:kind': changePost,
  'PATCH /api/core/performances/:id': corePerformancePatch,
  'POST /api/core/performances/:id/cancel': corePerformanceCancel,
  'GET /api/core/performances/:id/impact': corePerformanceImpact,
  'GET /api/box-office/comps': compsGet,
  'POST /api/box-office/comps': compsPost,
  'POST /api/box-office/comps/:id/approve': compApprove,
  'POST /api/box-office/comps/:id/decline': compDecline,
  'POST /api/box-office/comps/:id/withdraw': compWithdraw,
  'GET /api/box-office/book/performances/:id': bookGet,
  'POST /api/core/productions/:id/publish': publishProduction,
  'PUT /api/core/productions/:id/effects': setProductionEffects,
  'PUT /api/core/productions/:id/advisories': setProductionAdvisories,
  'PATCH /api/core/productions/:id': editProduction,
  'POST /api/payments/till/sale': tillSalePost,
  'POST /api/payments/till/session': tillSessionPost,
  'GET /api/payments/session': sessionGet,
  'POST /api/payments/intents/:id/cancel': intentCancelPost,
  'POST /api/payments/till/summary': tillSummaryPost,
  'GET /api/payments/till/discounts': tillDiscountsGet,
  'GET /api/core/home': homeGet,
  'POST /api/box-office/book/performances/:id/waiting-list': waitingListJoin,
  'GET /api/box-office/book/performances/:id/waiting-list': waitingListOpenGet,
  'POST /api/box-office/waiting-list/offer': waitingOfferPost,
  'POST /api/box-office/waiting-list/offer/accept': waitingAcceptPost,
  'POST /api/box-office/waiting-list/place': waitingPlacePost,
  'POST /api/box-office/waiting-list/leave': waitingLeavePost,
  'GET /api/box-office/performances/:id/waiting-list': waitingQueueGet,
  'POST /api/box-office/performances/:id/waiting-list/:entryId/offer': waitingOfferByHand,
  'POST /api/box-office/baskets/:id/extend': extendPost,
})

export const manager = person(['core.production.create', 'core.production.edit', 'core.performance.schedule', 'core.venue.manage', 'box-office.performance.manage', 'box-office.pricing.manage'])

let keys = 0
export async function req<T = any>(method: string, path: string, body?: unknown, actor: ReturnType<typeof person> | null = manager, headers: Record<string, string> = {}): Promise<{ status: number, body: T }> {
  const idempotency: Record<string, string> = method === 'POST' ? { 'idempotency-key': `bo${++keys}-${newId('req')}` } : {}
  const response = await call(handle, method, path, { actor: actor ?? undefined, body, headers: { ...idempotency, ...headers } })
  return { status: response.status, body: await response.json() as T }
}

/** Switches the modules on, sets the time zone and adds a cash provider, so a paid price can be sold. */
export async function ready(): Promise<void> {
  // No challenge secret, as at a theatre that has not set one: the challenge is then quietly off.
  await saveKey('CORE_TURNSTILE_SECRET_KEY', null)
  for (const id of ['finance', 'payments', 'box-office', 'promotions']) await setModule(id, true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await unit.commit()
  })
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cash', 'Cash', '[\"desk\"]', 'live', 1, ?, ?)").bind(newId('ppa'), NOV_16, NOV_16).run()
}

export interface House { productionId: string, performanceId: string, bandId: string, fullId: string, concessionId: string }

let n = 0
let types: { fullId: string, concessionId: string } | undefined

/**
 * A scheduled performance with one band of `capacity` seats, priced, and (unless told not to) on
 * sale. With `of`, another performance of that house's show, in the same band at the same prices.
 */
const publisher = person(['core.production.edit', 'core.production.publish'])
/** Gives the production what publishing asks for, then publishes it: the public booking page shows only a published one. */
export async function publish(h: Pick<House, 'productionId'>): Promise<{ status: number, body: any }> {
  await inContext(async () => (await import('../../../core/server/vocabularies/service')).ensureVocabularies())
  const category = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'core.production-category' AND slug = 'play'"))[0]!.id
  const edited = await req('PATCH', `/api/core/productions/${h.productionId}`, { summary: 'A play to book for.', categoryTermId: category, effectsConfirmedNone: true, advisoriesConfirmedNone: true }, publisher)
  expect(edited.status, JSON.stringify(edited.body)).toBe(200)
  return req('POST', `/api/core/productions/${h.productionId}/publish`, {}, publisher)
}

export async function house(capacity: number, options: { open?: boolean, houseCapacity?: number, startsAt?: number, of?: House } = {}): Promise<House> {
  n++
  resetRateLimits()
  const production = options.of ? { body: { id: options.of.productionId } } : await req('POST', '/api/core/productions', { title: `Box office show ${n}`, kind: 'own' })
  if (!options.of) expect((production as { status: number }).status, JSON.stringify(production.body)).toBe(200)
  const venue = await req('POST', '/api/core/venues', { name: `Box office venue ${n}` })
  const performance = await req('POST', `/api/core/productions/${production.body.id}/performances`, {
    venueId: venue.body.venueId, spaceId: venue.body.spaceId, startsAt: options.startsAt ?? Date.UTC(2027, 2, n % 28 + 1, 19, 30), capacity: options.houseCapacity ?? 500,
  })
  expect(performance.status, JSON.stringify(performance.body)).toBe(200)
  expect((await req('POST', `/api/core/performances/${performance.body.id}/schedule`, {})).status).toBe(200)
  if (!types) {
    const full = await req('POST', '/api/box-office/ticket-types', { name: 'Full price' })
    const concession = await req('POST', '/api/box-office/ticket-types', { name: 'Concession', kind: 'concession', proofNote: 'Bring proof' })
    // A new site's own Full price and Concession serve when they were made already.
    const named = async (name: string) => (await env.DB.prepare('SELECT id FROM box_office_ticket_types WHERE name = ?').bind(name).first<{ id: string }>())!.id
    types = { fullId: full.body.ticketTypeId ?? await named('Full price'), concessionId: concession.body.ticketTypeId ?? await named('Concession') }
  }
  const band = options.of ? { status: 200, body: { bandId: options.of.bandId } } : await req('POST', `/api/box-office/productions/${production.body.id}/bands`, { name: 'Stalls' })
  expect(band.status, JSON.stringify(band.body)).toBe(200)
  const made: House = { productionId: production.body.id, performanceId: performance.body.id, bandId: band.body.bandId, ...types }
  const sales = await req('PUT', `/api/box-office/performances/${made.performanceId}/sales`, { pools: [{ bandId: made.bandId, capacity }] })
  expect(sales.status, JSON.stringify(sales.body)).toBe(200)
  if (options.open === false) return made
  if (options.of) {
    const opened = await req('POST', `/api/box-office/performances/${made.performanceId}/sales/open`, {})
    expect(opened.status, JSON.stringify(opened.body)).toBe(200)
    return made
  }
  const prices = await req('POST', `/api/box-office/productions/${made.productionId}/prices`, { prices: [
    { bandId: made.bandId, ticketTypeId: made.fullId, amountMinor: 1200 },
    { bandId: made.bandId, ticketTypeId: made.concessionId, amountMinor: 800 },
  ] })
  expect(prices.status, JSON.stringify(prices.body)).toBe(200)
  const opened = await req('POST', `/api/box-office/performances/${made.performanceId}/sales/open`, {})
  expect(opened.status, JSON.stringify(opened.body)).toBe(200)
  return made
}

export type Outcome = { ok: true, basket: Basket } | { ok: false, code: string, reason: string }

/** One buyer's attempt, as a unit of its own, straight through the service: no rate limit in the way. */
export async function buy(h: House, quantity: number, lines?: BasketLineInput[]): Promise<Outcome> {
  try {
    const basket = await inContext(async () => {
      const unit = createUnit()
      const made = await createBasket(unit.view(), { performanceId: h.performanceId, lines: lines ?? [{ bandId: h.bandId, ticketTypeId: h.fullId, quantity }] })
      await unit.commit()
      return made
    })
    return { ok: true, basket }
  }
  catch (error: any) {
    if (error?.name !== 'Refusal') throw error
    return { ok: false, code: error.code, reason: error.reason }
  }
}
