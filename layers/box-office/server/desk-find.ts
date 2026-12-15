// Finding at the desk (BO-30): a booking by reference, desk code, ticket code, name or pass, and the
// performances the desk can sell for.
import { and, inArray, or, sql } from 'drizzle-orm'
import { all, can, first, nowMs, requirements, searchWords, useDb, useSetting, type Actor, type UnitView } from '#kit'
import { accountLabel, dayBounds, findAccounts, getPerformance, getProduction, listPerformances, operatingDayOf, productionNames } from '#modules/core'
import { signing } from '#kit/signing'
import { passCodeHashes } from './pass-holding'
import { hashOf } from './codes'
import { DOOR_CODE_PURPOSE, signedPart, TICKET_KIND } from './tickets'
import { orders } from './db/schema'
import { availabilityMany } from './availability'

export interface DeskOrder {
  orderId: string
  reference: string
  state: string
  channel: string
  currency: string
  totalMinor: number
  /** What is still to pay: the total of a reservation, nothing once confirmed. */
  amountDueMinor: number
  releaseAt: number | null
  keep: boolean
  /** A reservation released unpaid: the buyer can be seated again if seats are free. */
  released: boolean
  /** Who booked, as Identity names them, and for what: so the seller can tell they have the right booking. */
  buyer: string | null
  performance: { title: string, startsAt: number } | null
  /** The payment being taken for it, while one is: it can be cancelled, which puts a reservation back as it was. */
  intentId: string | null
  /** The buyer's account, so the till can sell them a pass that takes these tickets as its entries. */
  accountId: string | null
  /** The ticket whose own code was scanned, when it was found that way. */
  scannedLineId: string | null
  /** `free`: why a ticket cost nothing, a comp or a pass's entry, so the till can say so plainly (Matt, 19 November). */
  lines: { id: string, performanceId: string, bandId: string, ticketTypeId: string, ticketType: string, amountMinor: number, admittedAt: number | null, free: 'comp' | 'pass' | null }[]
}

/** One order as the desk shows it. Nothing about the buyer: that is the account's, and Identity's to show. */
export async function deskOrder(orderId: string, scannedLineId: string | null = null): Promise<DeskOrder | null> {
  const order = await first<{ id: string, reference: string, state: string, channel: string, currency: string, total_minor: number, release_at: number | null, keep: number, intent_id: string | null, account_id: string | null, reserved_at: number | null }>(
    'SELECT id, reference, state, channel, currency, total_minor, release_at, keep, intent_id, account_id, reserved_at FROM box_office_orders WHERE id = ?', orderId)
  if (!order) return null
  const lines = await all<{ id: string, performance_id: string, band_id: string, ticket_type_id: string, type_name: string, amount_minor: number, admitted_at: number | null, comp: number, pass: number }>(
    `SELECT l.id, l.performance_id, l.band_id, l.ticket_type_id, t.name AS type_name, l.amount_minor, k.admitted_at,
        (l.comp_request_id IS NOT NULL OR t.kind = 'complimentary') AS comp, l.pass_redemption_id IS NOT NULL AS pass FROM box_office_order_lines l
      JOIN box_office_ticket_types t ON t.id = l.ticket_type_id LEFT JOIN box_office_tickets k ON k.order_line_id = l.id AND k.state = 'valid'
      WHERE l.order_id = ? AND l.kind = 'ticket' AND l.state = 'live' ORDER BY l.id`, order.id)
  return {
    orderId: order.id,
    reference: order.reference,
    state: order.state,
    channel: order.channel,
    currency: order.currency,
    totalMinor: order.total_minor,
    amountDueMinor: order.state === 'reserved' || order.state === 'awaiting_payment' ? order.total_minor : 0,
    releaseAt: order.release_at,
    keep: !!order.keep,
    released: order.state === 'expired' && order.reserved_at !== null,
    buyer: order.account_id ? await accountLabel(order.account_id) : null,
    performance: lines[0] ? await showOf(lines[0].performance_id) : null,
    intentId: order.state === 'awaiting_payment' ? order.intent_id : null,
    accountId: order.account_id,
    scannedLineId: lines.some(l => l.id === scannedLineId) ? scannedLineId : null,
    lines: lines.map(l => ({ id: l.id, performanceId: l.performance_id, bandId: l.band_id, ticketTypeId: l.ticket_type_id, ticketType: l.type_name, amountMinor: l.amount_minor, admittedAt: l.admitted_at, free: l.comp ? 'comp' as const : l.pass ? 'pass' as const : null })),
  }
}

export async function showOf(performanceId: string): Promise<{ title: string, startsAt: number }> {
  const performance = await getPerformance(performanceId)
  return { title: (await getProduction(performance.productionId)).title, startsAt: performance.startsAt }
}

/** The booking a ticket's own door code belongs to, scanned at the till from the ticket email or a printed ticket. */
async function byTicketCode(code: string): Promise<{ orderId: string, lineId: string } | null> {
  const parts = code.split('.')
  if (parts.length !== 4 || parts[0] !== TICKET_KIND) return null // not-policy: kind, key id, code and signature
  const [kind, keyId, random, signature] = parts as [string, string, string, string]
  if (!await signing.verify(DOOR_CODE_PURPOSE, keyId, signedPart(kind, keyId, random), signature)) return null
  const found = await first<{ order_id: string, line_id: string }>(
    'SELECT l.order_id, l.id AS line_id FROM box_office_tickets k JOIN box_office_order_lines l ON l.id = k.order_line_id WHERE k.code_hash = ?', await hashOf(random))
  return found ? { orderId: found.order_id, lineId: found.line_id } : null
}

// A reservation released unpaid: still found, so the buyer can be seated again.
const RELEASED = sql`(${orders.state} = 'expired' AND ${orders.reservedAt} IS NOT NULL)`

const BY_NAME = 8 // not-policy: enough bookings under one name to pick from at the desk
const SINCE = 6 * 3_600_000 // not-policy: a performance that began this evening still counts as tonight's

/**
 * Finds an order by what the buyer shows: the booking reference, the desk code or a pass code, typed or scanned.
 * Failing that, someone who may look people up finds bookings by the buyer's name or address: those
 * for performances still to come or tonight, soonest first.
 */
export async function findOrders(query: string, by?: { unit: UnitView, actor: Actor }): Promise<DeskOrder[]> {
  const exact = await findByCode(query)
  if (exact.length || !by || !searchWords(query).words.length || !(await can(by.actor, 'core.account.find')).allowed) return exact
  const buyers = await findAccounts(by.unit, by.actor, query, 'box-office.orders')
  const showing = sql`(SELECT min(p.starts_at) FROM box_office_order_lines l JOIN core_performances p ON p.id = l.performance_id
    WHERE l.order_id = ${orders.id} AND l.kind = 'ticket' AND l.state = 'live')`
  const found = await useDb().select({ id: orders.id }).from(orders)
    .where(and(or(inArray(orders.state, ['reserved', 'awaiting_payment', 'confirmed']), RELEASED), sql`${orders.accountId} IN (${buyers})`, sql`${showing} > ${nowMs() - SINCE}`))
    .orderBy(showing).limit(BY_NAME)
  return (await Promise.all(found.map(o => deskOrder(o.id)))).filter(o => o !== null)
}

async function findByCode(query: string): Promise<DeskOrder[]> {
  const typed = query.trim().toUpperCase()
  if (!typed) return []
  const ticket = await byTicketCode(query.trim())
  if (ticket) {
    const found = await deskOrder(ticket.orderId, ticket.lineId)
    return found ? [found] : []
  }
  const found = await all<{ id: string }>(
    "SELECT id FROM box_office_orders WHERE (state IN ('reserved', 'awaiting_payment', 'confirmed', 'cancelled') OR (state = 'expired' AND reserved_at IS NOT NULL)) AND (reference = ?1 OR desk_code_hash = ?2) ORDER BY created_at DESC LIMIT 5", // not-policy: both are unique, so one is expected
    typed, await hashOf(typed))
  const byPass = found.length ? [] : await bookedTonightWithPass(query)
  return (await Promise.all([...found, ...byPass].map(o => deskOrder(o.id)))).filter(o => o !== null)
}

/** A pass code stands for the bookings it made for tonight's show night (Matt, 19 November); none, and the till offers it a new entry. */
async function bookedTonightWithPass(typed: string): Promise<{ id: string }[]> {
  const { start, end } = await dayBounds(await operatingDayOf(nowMs()))
  return all<{ id: string }>(
    `SELECT DISTINCT o.id FROM box_office_passes p JOIN box_office_pass_redemptions r ON r.pass_id = p.id AND r.state = 'live'
      JOIN box_office_orders o ON o.id = r.order_id JOIN core_performances f ON f.id = r.performance_id
      WHERE (p.code_hash = ? OR p.alias_hash = ?) AND p.state = 'active' AND o.state IN ('reserved', 'awaiting_payment', 'confirmed') AND f.starts_at >= ? AND f.starts_at < ?
      ORDER BY f.starts_at LIMIT ?`, ...await passCodeHashes(typed), start, end, BY_NAME)
}

const AHEAD = 366 * 86_400_000 // not-policy: how far ahead the desk's list looks; phone bookings are taken for any performance on sale
const MOST = 60 // not-policy: performances offered at the desk at once

export interface DeskPerformance {
  performanceId: string
  title: string
  startsAt: number
  state: string
  currency: string | null
  /**
   * `reference`, on a member price: what the buyer may give instead of the seller checking by hand,
   * worded by its source. `holder`: each ticket is for someone who qualifies, named at the till.
   */
  rows: { bandId: string, band: string, ticketTypeId: string, ticketType: string, amountMinor: number, free: number, reference?: { label: string, field?: string, noun?: string, shape: string }, holder?: true, companion?: true }[]
}

/** The performances a seller can sell for now: set up for sale, and not yet past the desk's closing time. */
export async function deskPerformances(): Promise<DeskPerformance[]> {
  const at = nowMs()
  const until = (await useSetting('box-office.sales.desk-until-after') as number) * 1000 // not-policy: seconds to milliseconds
  const sold = new Map((await all<{ performance_id: string, state: string }>("SELECT performance_id, state FROM box_office_performance_sales WHERE state <> 'draft'")).map(r => [r.performance_id, r.state]))
  const coming = (await listPerformances({ state: 'scheduled', from: at - until, to: at + AHEAD })).filter(p => sold.has(p.id) && p.startsAt + until > at).slice(0, MOST)
  // An online-only type is not offered at the desk.
  const kinds = await all<{ id: string, name: string, kind: string, requirement_refs: string | null }>("SELECT id, name, kind, requirement_refs FROM box_office_ticket_types WHERE channel <> 'online'")
  const names = new Map(kinds.map(t => [t.id, t.name]))
  // A companion ticket is named for the person on the access scheme it goes with, not the companion.
  const companions = new Set(kinds.filter(t => t.kind === 'companion').map(t => t.id))
  // A member price can take the buyer's reference, such as a student ID, typed by the seller in place of checking by hand.
  const refsOf = new Map(kinds.map(t => [t.id, t.requirement_refs ? JSON.parse(t.requirement_refs) as string[] : []]))
  const described = await requirements.describe([...new Set([...refsOf.values()].flat())])
  const referenceOf = (typeId: string) => (refsOf.get(typeId) ?? []).map(ref => described[ref]?.presentable).find(Boolean)
  const [titles, availableOf] = await Promise.all([productionNames(coming.map(p => p.productionId)), availabilityMany(coming.map(p => p.id))])
  return coming.map((performance) => {
    const available = availableOf.get(performance.id)!
    return {
      performanceId: performance.id,
      title: titles.get(performance.productionId)?.title ?? '',
      startsAt: performance.startsAt,
      state: sold.get(performance.id)!,
      currency: available.currency,
      rows: available.bands.flatMap(b => b.prices.filter(x => names.has(x.ticketTypeId)).map((x) => {
        const reference = referenceOf(x.ticketTypeId)
        return { bandId: b.bandId, band: b.name, ticketTypeId: x.ticketTypeId, ticketType: names.get(x.ticketTypeId) ?? '', amountMinor: x.amountMinor, free: b.free, ...(reference ? { reference } : {}), ...(refsOf.get(x.ticketTypeId)?.length ? { holder: true as const } : {}), ...(companions.has(x.ticketTypeId) ? { companion: true as const } : {}) }
      })),
    }
  })
}
