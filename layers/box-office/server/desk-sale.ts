// The desk (R-3, R-4, R-5, BO-30; Box office specification, part 3, "Reserve now, pay at the desk",
// and part 4, "One payment with several owners"). A seller finds a reservation by its reference or
// desk code, changes it to who actually came, and takes payment through the till, where Box office
// is one panel among others. The panel prepares either a reservation or a new sale as an order
// waiting for that one payment; when the money arrives the settlement handler confirms it, issues
// the tickets and, if the buyer is standing there, admits them, in Payments' one batch. A payment
// that ends without the money puts a reservation back as it was and lets a new sale's seats go.
// This file prepares and issues the panel's sale or reservation payment; the rest of the desk is in desk-*.ts.
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { all, createUnit, first, newId, nowMs, refuse, requireAbility, useContext, useSetting, type UnitView } from '#kit'
import { addressFor, canonicalAccount, findOrCreateAccount, getPerformance, operatingDayOf } from '#modules/core'
import type { DeskContext, PricedSale, PricingItem, SummaryLine } from '#modules/payments'
import { owedHere, passOwing } from './pass-sales'
import { planOrder, writeOrder, type OrderPlan } from './baskets'
import { sellFromHold } from './staff-holds'
import { newReference } from './codes'
import { confirmOrder } from './confirm'
import { attachExchange, exchangeDifference, isExchangeRecord, prepareExchange } from './exchange'
import { liveLines, ORDER, sayMoney, type LineRow, type OrderRow } from './orders'
import { passItems, pricedTickets, ticketItems, unpriced, type PricedTickets } from './promotions'
import { salesOf } from './setup'
import { feeMinorOf } from './fees'

const DESK_HOLD = 30 * 60_000 // not-policy: as long as the till keeps a payment open; Payments ends the hold, not this time

// `references`: a buyer's student IDs or member numbers, typed by the seller in place of checking by hand.
// `holders`: the account named for each ticket of a type with requirements, found by card or by name.
const line = z.object({ bandId: z.string(), ticketTypeId: z.string(), quantity: z.number().int().min(1).max(500), references: z.array(z.string().max(64)).max(500).optional(), holders: z.array(z.string().max(64)).max(500).optional() }).strict() // not-policy: the setting's own ceiling; the longest reference any list holds
const reservationInput = z.object({ orderId: z.string(), expectedTotalMinor: z.number().int().min(0), admit: z.boolean().optional() }).strict()
// `email`, if the buyer wants their tickets sent: the order then belongs to the account for that address.
// `accountId` instead, when the seller picked the buyer from the person picker: the order is theirs.
// A code the buyer gives is the till's, for the whole sale: the till prices every panel together.
const id = z.string().min(1).max(64) // not-policy: shape bound
// A pass's code as typed or scanned: an imported pass keeps its old system's longer code as well.
const passCode = z.string().trim().min(1).max(500) // not-policy: shape bound, longer than any old system's pass code
// `passes`: each gives one entry (BO-64). `buy`: passes sold here, each with its first entry here
// unless `entry` is false, and its holder when the seller picked one. `collect`: passes whose money
// is still owed, paid for here on their own.
const passAsk = z.object({ code: passCode, bandId: id.optional(), wheelchair: z.boolean().optional() }).strict()
const passBuy = z.object({ passTypeId: id, passPriceId: id, bandId: id.optional(), wheelchair: z.boolean().optional(), entry: z.boolean().optional(), accountId: id.optional(), email: z.email().max(254).optional(), reference: z.string().trim().min(1).max(64).optional() }).strict() // not-policy: the longest address; the longest reference any list holds
  .refine(b => !(b.accountId && b.email), { message: 'A pass is held by a person or an address, not both.' })
const saleInput = z.object({
  performanceId: z.string(),
  lines: z.array(line).max(50), // not-policy: more kinds of ticket than any performance sells
  passes: z.array(passAsk).max(50).optional(), // not-policy: more passes than one group brings
  buy: z.array(passBuy).max(20).optional(), // not-policy: more passes than one sale sells
  collect: z.array(passCode).max(20).optional(), // not-policy: as many as `buy`
  // Tickets the pass holder already has for other shows, for the passes sold here to cover.
  cover: z.array(id).max(50).optional(), // not-policy: more tickets than one person holds
  admit: z.boolean().optional(),
  email: z.email().max(254).optional(), // not-policy: the longest address
  accountId: id.optional(),
  // A staff hold the tickets are sold from (BO-36): its places come back to sale in the same batch.
  fromHold: id.optional(),
}).strict()
  .refine(sale => !(sale.email && sale.accountId), { message: 'A sale goes to an address or a person, not both.' })
  .refine(sale => sale.lines.length || sale.passes?.length || sale.buy?.length || sale.collect?.length, { message: 'There is nothing in the sale.' })
const exchangeInput = z.object({
  exchange: z.object({
    orderId: id,
    performanceId: id,
    lines: z.array(z.object({ lineId: id, bandId: id, ticketTypeId: id }).strict()).min(1).max(50), // not-policy: more lines than any order holds
    expectedDifferenceMinor: z.number().int().min(1),
  }).strict(),
}).strict()
type ReservationInput = z.infer<typeof reservationInput>
type SaleInput = z.infer<typeof saleInput>
type ExchangePanelInput = z.infer<typeof exchangeInput>['exchange']

/** What the seller put in Box office's panel: a reservation to pay for, tickets to sell, or the difference on an exchange. */
export function panelInput(input: unknown): { reservation: ReservationInput } | { sale: SaleInput } | { exchange: ExchangePanelInput } {
  const kind = !input || typeof input !== 'object' ? 'sale' : 'exchange' in input ? 'exchange' : 'orderId' in input ? 'reservation' : 'sale'
  const parsed = kind === 'exchange' ? exchangeInput.safeParse(input) : kind === 'reservation' ? reservationInput.safeParse(input) : saleInput.safeParse(input)
  if (!parsed.success) refuse('box-office.desk.bad-input', 'The box office panel was not filled in properly.', { status: 422 })
  if (kind === 'exchange') return { exchange: (parsed.data as z.infer<typeof exchangeInput>).exchange }
  return kind === 'reservation' ? { reservation: parsed.data as ReservationInput } : { sale: parsed.data as SaleInput }
}

export const CHANGED = { code: 'box-office.order.lines-changed', reason: 'This reservation has just changed.', remedy: 'Find it again to see what is reserved.' }

export async function reservation(orderId: string): Promise<{ order: OrderRow, lines: LineRow[] }> {
  const order = await first<OrderRow>(`${ORDER} WHERE id = ?`, orderId)
  if (!order) refuse('box-office.order.not-found', 'There is no such order.', { status: 404 })
  if (order.state !== 'reserved') refuse('box-office.desk.not-reserved', 'This order is not a reservation waiting to be paid for.', { status: 409 })
  return { order, lines: await liveLines(order.id) }
}

/** Whether a sale holds anything for its performance, rather than only passes sold or paid for on their own. */
export const forPerformance = (input: SaleInput) => input.lines.length > 0 || !!input.passes?.length || !!input.buy?.some(b => b.entry !== false)

/** Refuses unless the desk may sell new seats for the performance now. */
export async function sellingAtDesk(performanceId: string, at: number): Promise<void> {
  const sales = await salesOf(performanceId)
  if (!sales || sales.state === 'draft') refuse('box-office.sales.none', 'This performance is not set up for sale.', { status: 404 })
  // Paused stops new sales at the desk as it does online. Closed is only online sales having ended.
  if (sales.state === 'paused') refuse('box-office.sales.paused', 'Sales are paused for this performance.', { status: 409 })
  const performance = await getPerformance(performanceId)
  const until = performance.startsAt + (await useSetting('box-office.sales.desk-until-after') as number) * 1000 // not-policy: seconds to milliseconds
  if (performance.state !== 'scheduled' || at >= until) refuse('box-office.sales.closed', 'Sales have closed for this performance.', { status: 409 })
}

/** The desk sale planned: its tickets, its passes' entries, and what is paid for passes. Reads only. */
export async function deskSale(input: SaleInput, at: number, priced?: PricedSale): Promise<OrderPlan> {
  if (forPerformance(input)) {
    await sellingAtDesk(input.performanceId, at)
    const quantity = input.lines.reduce((sum, l) => sum + l.quantity, 0) + (input.passes?.length ?? 0) + (input.buy ?? []).filter(b => b.entry !== false).length
    const cap = await useSetting('box-office.orders.desk-seat-cap') as number
    if (quantity > cap) refuse('box-office.order.too-many', `At most ${cap} tickets in one desk order.`, { status: 422 })
  }
  const plan = await planOrder({ performanceId: input.performanceId, lines: input.lines, passes: input.passes, buy: input.buy, cover: input.cover }, { channel: 'desk', account: null }, at, undefined, (lines, passes) => deskDiscounts(lines, priced, passes.length))
  // A pass paid for on its own: what it owes is collected here, unless a live booking already waits to.
  const collecting = await owedHere(await Promise.all((input.collect ?? []).map(code => passOwing(code))), at)
  const owed = [...plan.owed]
  for (const o of collecting) {
    if (owed.some(x => x.pass.passId === o.pass.passId)) continue
    owed.push(o)
  }
  const extra = owed.slice(plan.owed.length).reduce((sum, o) => sum + o.pass.owedMinor, 0)
  if (input.collect?.length && !extra)
    refuse('box-office.pass.owed-elsewhere', 'That pass is to be paid for with a reservation already.', { status: 409, remedy: 'Find the reservation and take payment for it.', fields: { pass: 'owed-elsewhere' } })
  return { ...plan, owed, totalMinor: plan.totalMinor + extra }
}

/** The till's lines for a planned sale: each ticket, each pass's entry, then each pass sold or paid for. */
function saleLines(plan: OrderPlan, names: Map<string, string>): SummaryLine[] {
  // A discounted ticket is named with the code it was given for, or the offer's own label.
  const nameOf = new Map(plan.tickets.priced.applied.map(a => [a.promotionId, a.code ?? a.label]))
  const said = (i: number) => [...new Set(plan.tickets.priced.savings.filter(s => s.key === String(i)).map(s => nameOf.get(s.promotionId)))].join(', ')
  const tickets: SummaryLine[] = plan.lines.map((l, i) => {
    const pass = plan.entryOf[i]
    if (pass) return { label: `${names.get(l.ticketTypeId) && l.priceId ? `${names.get(l.ticketTypeId)}, ` : ''}${pass.name} entry`, amountMinor: 0 }
    return { label: plan.discounts[i] ? `${names.get(l.ticketTypeId) ?? ''} (${said(i)})` : names.get(l.ticketTypeId) ?? '', amountMinor: plan.charged[i]! }
  })
  // Each pass sold is a line of its own with a key, so a split sale says who paid for it: it is theirs.
  const sold = plan.planned.map((p, i) => ({ label: `${p.judged.name}, ${p.judged.priceName}`, amountMinor: p.amountMinor - p.creditMinor, key: `pass:${i}` }))
  const owed = plan.owed.map(o => ({ label: `${o.pass.name}, ${o.pass.priceName} (owed)`, amountMinor: o.pass.owedMinor, key: `owed:${o.pass.passId}` }))
  return [...tickets, ...sold, ...owed, ...(plan.feeMinor ? [{ label: BOOKING_FEE, amountMinor: plan.feeMinor }] : [])]
}

const BOOKING_FEE = 'Booking fee'

/** The sale's tickets as the till priced them with its other panels (payments.pricing); at list prices when it did not. */
function deskDiscounts(lines: readonly unknown[], priced: PricedSale | undefined, passes: number): PricedTickets {
  return priced ? pricedTickets(lines, priced, passes) : unpriced(lines.length, passes)
}

/** The panel's tickets for the till to price with the rest of the sale: a sale's only, since a reservation and an exchange are priced already. Reads only. */
export async function deskItems(context: Pick<DeskContext, 'input'>): Promise<PricingItem[]> {
  const input = panelInput(context.input)
  if (!('sale' in input)) return []
  const plan = await deskSale(input.sale, nowMs())
  // The tickets bought and the passes sold: a pass's entry is never discounted.
  const passes = plan.planned.map(p => ({ passTypeId: p.judged.passTypeId, passPriceId: p.buy.passPriceId, listMinor: p.listMinor, reduced: p.reduced }))
  return [...await ticketItems(input.sale.performanceId, plan.lines.slice(0, plan.bought)), ...passItems(passes)]
}

/**
 * Where the panel's sale happens, for a till session it opens: the space of the performance it is
 * for, when that performance is today (tonight's show); otherwise it says nothing. Reads only.
 */
export async function deskSpace(context: Pick<DeskContext, 'input'>): Promise<string | null> {
  const input = panelInput(context.input)
  const performanceId = 'sale' in input
    ? input.sale.performanceId
    : 'reservation' in input
      ? (await first<{ performance_id: string }>('SELECT performance_id FROM box_office_order_lines WHERE order_id = ? AND performance_id IS NOT NULL LIMIT 1', input.reservation.orderId))?.performance_id
      : input.exchange.performanceId
  if (!performanceId) return null
  const performance = await getPerformance(performanceId).catch(() => null)
  if (!performance?.spaceId) return null
  return await operatingDayOf(performance.startsAt) === await operatingDayOf(nowMs()) ? performance.spaceId : null
}

/** The panel's lines and amount, for the till to show. Reads only. */
export async function deskSummary(context: Pick<DeskContext, 'input' | 'priced'>): Promise<{ lines: SummaryLine[], amountMinor: number }> {
  const input = panelInput(context.input)
  if ('exchange' in input) {
    const { orderId, expectedDifferenceMinor: _, ...target } = input.exchange
    return exchangeDifference(orderId, target)
  }
  let lines: SummaryLine[]
  if ('reservation' in input) {
    lines = (await reservation(input.reservation.orderId)).lines.map(l => ({ label: l.type_name, amountMinor: l.amount_minor, key: l.id }))
    const fee = await feeMinorOf(input.reservation.orderId)
    if (fee) lines.push({ label: BOOKING_FEE, amountMinor: fee })
  }
  else {
    const names = new Map((await all<{ id: string, name: string }>('SELECT id, name FROM box_office_ticket_types')).map(t => [t.id, t.name]))
    lines = saleLines(await deskSale(input.sale, nowMs(), context.priced), names)
  }
  return { lines, amountMinor: lines.reduce((sum, l) => sum + l.amountMinor, 0) }
}

/** Makes the panel's sale real but unpaid, as an order waiting for the till's payment. */
export async function deskPrepare(unit: UnitView, context: DeskContext): Promise<{ owner: { module: string, record: string }, amountMinor: number }> {
  const actor = useContext().actor
  const input = panelInput(context.input)
  const at = nowMs()

  if ('exchange' in input) {
    const { orderId, ...target } = input.exchange
    await requireAbility(actor, 'box-office.order.exchange', ['box-office.order', orderId])
    const { exchangeId, differenceMinor } = await prepareExchange(unit, orderId, target, actor.accountId!)
    return { owner: { module: 'box-office', record: exchangeId }, amountMinor: differenceMinor }
  }

  if ('reservation' in input) {
    const { order, lines } = await reservation(input.reservation.orderId)
    await requireAbility(actor, 'box-office.order.take-payment', ['box-office.order', order.id])
    if (order.total_minor !== input.reservation.expectedTotalMinor)
      refuse('box-office.order.total-changed', `The amount due on this reservation is now ${await sayMoney(order.total_minor, order.currency)}, not the ${await sayMoney(input.reservation.expectedTotalMinor, order.currency)} shown.`, { status: 409, remedy: 'Find it again and check what is due.' })
    if (!lines.length || order.total_minor <= 0) refuse('box-office.desk.nothing-to-pay', 'There is nothing to pay on this reservation.', { status: 409 })
    // The seats stay as they are, confirmed under the reservation's hold: only the order moves.
    unit.add(sql`UPDATE box_office_orders SET state = 'awaiting_payment', session_id = ${context.sessionId}, sold_by = ${actor.accountId ?? null}, admit_on_payment = ${input.reservation.admit ? 1 : 0}, updated_at = ${at}
      WHERE id = ${order.id} AND state = 'reserved' AND total_minor = ${order.total_minor}`).expect(1, CHANGED)
    unit.audit({ action: 'state', record: ['box-office.order', order.id], detail: { from: 'reserved', to: 'awaiting_payment' } })
    return { owner: { module: 'box-office', record: order.id }, amountMinor: order.total_minor }
  }

  await requireAbility(actor, 'box-office.order.sell', ['core.performance', input.sale.performanceId])
  // New tickets or a pass need somewhere to send them, where the theatre says so; a split sale's receipts come as each person pays.
  if ((input.sale.lines.length || input.sale.buy?.length) && !context.receipt && !context.split && await useSetting('box-office.sales.desk-email'))
    refuse('box-office.desk.email-needed', 'Tickets sold here need an email address for their receipt.', { status: 422, remedy: 'Type the buyer\'s email in the receipt box.', fields: { receipt: 'required' } })
  const plan = await deskSale(input.sale, at, context.priced)
  if (plan.totalMinor <= 0) {
    if (plan.entryOf.some(Boolean)) refuse('box-office.desk.issue-instead', 'There is nothing to pay for these entries.', { status: 422, remedy: 'Book them from the box office panel, without the till.' })
    refuse('box-office.desk.nothing-to-pay', 'These tickets cost nothing, so there is no payment to take for them.', { status: 422 })
  }
  const { order: { id: orderId } } = await writeDeskOrder(unit, input.sale, plan, at, at + DESK_HOLD)
  unit.add(sql`UPDATE box_office_orders SET state = 'awaiting_payment', session_id = ${context.sessionId}, sold_by = ${actor.accountId ?? null}, admit_on_payment = ${input.sale.admit ? 1 : 0}, updated_at = ${at}
    WHERE id = ${orderId} AND state = 'basket'`).expect(1)
  unit.add(sql`UPDATE box_office_holds SET kind = 'payment', updated_at = ${at} WHERE order_id = ${orderId} AND kind = 'basket'`).expect(1)
  return { owner: { module: 'box-office', record: orderId }, amountMinor: plan.totalMinor }
}

/**
 * Writes a planned desk sale as a basket: its order, hold, seats, lines and passes. An anonymous
 * sale: nobody's details are taken unless the buyer wants the tickets sent. Then the order belongs
 * to the account for that address, made unclaimed if there is none, exactly as a phone reservation
 * does, and the confirmation goes there. The till is told nothing about them. An order starts as a
 * basket and moves on in the same batch, as one bought online does.
 */
export async function writeDeskOrder(unit: UnitView, sale: SaleInput, plan: OrderPlan, at: number, expiresAt: number, taken: { channel: 'desk' | 'phone', accountId?: string } = { channel: 'desk' }): Promise<{ order: OrderRow, lineIds: string[] }> {
  const actor = useContext().actor
  if (sale.fromHold) await sellFromHold(unit, { performanceId: sale.performanceId, fromHold: sale.fromHold, lines: sale.lines })
  const holdId = newId('hold')
  const order: OrderRow = {
    id: newId('ord'), reference: newReference(), state: 'basket', account_id: taken.accountId ?? await deskBuyer(unit, sale), currency: plan.currency, total_minor: plan.totalMinor, expires_at: expiresAt,
    release_at: null, intent_id: null, confirm_email: null, confirm_name: null, booked_with: null, admit_on_payment: 0, sold_by: actor.accountId ?? null,
  }
  unit.add(sql`INSERT INTO box_office_orders (id, reference, channel, state, account_id, signed_in, currency, total_minor, sold_by, expires_at, keep, created_at, updated_at)
    VALUES (${order.id}, ${order.reference}, ${taken.channel}, 'basket', ${order.account_id}, 0, ${order.currency}, ${order.total_minor}, ${order.sold_by}, ${expiresAt}, 0, ${at}, ${at})`)
  unit.add(sql`INSERT INTO box_office_holds (id, kind, order_id, held_by, created_at, updated_at) VALUES (${holdId}, 'basket', ${order.id}, ${actor.accountId ?? null}, ${at}, ${at})`)
  unit.audit({ action: 'create', record: ['box-office.order', order.id], detail: { channel: taken.channel } })
  // A pass's holder given by address is the account for it, made unclaimed if there is none.
  // Each address once, and the buyer's own address is the buyer.
  const made = new Map<string, string>(sale.email && order.account_id ? [[sale.email.toLowerCase(), order.account_id]] : [])
  for (const p of plan.planned) {
    const address = p.buy.email?.toLowerCase()
    if (!address || p.judged.accountId) continue
    if (!made.has(address)) made.set(address, (await findOrCreateAccount(unit, { address, origin: 'guest' })).accountId)
    p.judged.accountId = made.get(address)!
  }
  const lineIds = await writeOrder(unit, plan, { orderId: order.id, holdId, expiresAt, issuedBy: actor.accountId ?? null }, at)
  return { order, lineIds }
}

async function deskBuyer(unit: UnitView, sale: SaleInput): Promise<string | null> {
  if (sale.accountId) return pickedBuyer(sale.accountId)
  return sale.email ? (await findOrCreateAccount(unit, { address: sale.email, origin: 'guest' })).accountId : null
}

const FREE_HOLD = 60_000 // not-policy: the batch confirms the order it opens; the expiry only has to be in the future

/**
 * A desk sale with nothing to pay, such as a pass's entry for tonight (BO-64): booked and its
 * tickets issued at once, with no payment, and admitted if the holder is going in now.
 */
export async function issueDeskSale(unit: UnitView, input: unknown): Promise<{ orderId: string, reference: string }> {
  const actor = useContext().actor
  const parsed = panelInput(input)
  if (!('sale' in parsed)) refuse('box-office.desk.bad-input', 'The box office panel was not filled in properly.', { status: 422 })
  const sale = parsed.sale
  await requireAbility(actor, 'box-office.order.sell', ['core.performance', sale.performanceId])
  const at = nowMs()
  const plan = await deskSale(sale, at)
  if (plan.totalMinor > 0) refuse('box-office.desk.to-pay', 'There is something to pay for this sale.', { status: 409, remedy: 'Take payment for it at the till.' })
  // With nobody named, entries on one holder's passes are theirs, so the booking is in their account and emailed to them.
  const holder = sale.accountId || sale.email ? null : await passHolderOf(plan)
  const { order, lineIds } = await writeDeskOrder(unit, sale, plan, at, at + FREE_HOLD, holder ? { channel: 'desk', accountId: holder } : undefined)
  await confirmOrder(unit, order, await freeLines(plan, lineIds), { from: 'basket', ...(sale.admit && actor.accountId ? { admitBy: actor.accountId } : {}) })
  return { orderId: order.id, reference: order.reference }
}

/**
 * A pass scanned at the door with no booking tonight, of a type its holders need not book ahead
 * (Matt, 19 November): its entry is booked exactly as the till's "Book the entry" books it, in a unit
 * of its own, and the ticket returned for the door to admit. Refuses as the till would: the pass
 * cannot be used tonight, owes money, or there is no seat.
 */
export async function bookPassEntryAtDoor(performanceId: string, code: string): Promise<string> {
  const sale: SaleInput = { performanceId, lines: [], passes: [{ code }] }
  const at = nowMs()
  const plan = await deskSale(sale, at)
  if (plan.totalMinor > 0) {
    const owed = new Intl.NumberFormat('en-GB', { style: 'currency', currency: plan.currency }).format(plan.totalMinor / 100) // not-policy: minor units to units
    refuse('box-office.door.pass-owes', `This pass still owes ${owed}.`, { status: 409, remedy: 'Send them to the box office or the bar to pay and book their entry.' })
  }
  const holder = await passHolderOf(plan)
  const unit = createUnit()
  const { order, lineIds } = await writeDeskOrder(unit.view(), sale, plan, at, at + FREE_HOLD, holder ? { channel: 'desk', accountId: holder } : undefined)
  await confirmOrder(unit.view(), order, await freeLines(plan, lineIds), { from: 'basket' })
  await unit.commit()
  const ticket = await first<{ id: string }>("SELECT id FROM box_office_tickets WHERE order_line_id = ? AND state = 'valid'", lineIds[0])
  if (!ticket) refuse('box-office.ticket.not-issued', 'The entry could not be booked.', { status: 409, remedy: 'Send them to the box office.' })
  return ticket.id
}

/** A free desk sale's lines as confirming them needs them, each named for its ticket type or pass. */
async function freeLines(plan: OrderPlan, lineIds: string[]): Promise<LineRow[]> {
  const types = new Map((await all<{ id: string, name: string, kind: string }>('SELECT id, name, kind FROM box_office_ticket_types')).map(t => [t.id, t]))
  return plan.lines.map((l, i) => ({
    id: lineIds[i]!, performance_id: plan.performanceId, band_id: l.bandId, ticket_type_id: l.ticketTypeId, amount_minor: 0,
    type_name: plan.entryOf[i] && !l.priceId ? plan.entryOf[i]!.name : types.get(l.ticketTypeId)?.name ?? '', type_kind: types.get(l.ticketTypeId)?.kind ?? 'standard', band_name: null, pass_entry: plan.entryOf[i] ? 1 : 0,
  }))
}

/** Puts the till's payment on the order or exchange just prepared, so settling and releasing know it from any other. */
export function deskAttach(unit: UnitView, orderId: string, intentId: string): void {
  if (isExchangeRecord(orderId)) return attachExchange(unit, orderId, intentId)
  unit.add(sql`UPDATE box_office_orders SET intent_id = ${intentId} WHERE id = ${orderId} AND state = 'awaiting_payment' AND intent_id IS NULL`).expect(1, CHANGED)
}

/**
 * A buyer the seller picked in the till's buyer box: the account they live on now, if it has an
 * address to send the tickets to. Selling already asked for box-office.order.sell, which is what
 * the box's search needs; the till still shows nothing about them.
 */
export async function pickedBuyer(picked: string): Promise<string> {
  const accountId = await canonicalAccount(picked)
  if (!await addressFor(accountId, 'audience')) refuse('box-office.desk.no-address', 'There is no email address for this person, so the tickets cannot be sent.', { status: 422, remedy: 'Type their email address instead.' })
  return accountId
}

/** The one person holding every pass used for an entry in the plan, when they have an address to write to; otherwise null. */
export async function passHolderOf(plan: OrderPlan): Promise<string | null> {
  const holders = [...new Set(plan.entryOf.map(p => p?.accountId).filter((a): a is string => !!a))]
  if (holders.length !== 1) return null
  const accountId = await canonicalAccount(holders[0]!)
  return await addressFor(accountId, 'audience') ? accountId : null
}
