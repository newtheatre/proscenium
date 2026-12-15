// The waiting list for a sold-out performance (BO-60, BO-61; part 3, "The waiting list"). A place is an
// address and a party size, with no account. Seats that come back go to the earliest place that fits,
// held under a waiting-list hold on an order with no lines yet; taking the offer makes that hold the basket.
import { all, createUnit, first, isRefusal, log, momentInWords, newId, nowMs, refuse, useContext, useSetting, type UnitView } from '#kit'
import { formatDuration } from '#kit/duration'
import { getProduction, notifyAddress } from '#modules/core'
import { availability } from './availability'
import { onSaleOnline, planOrder, writeOrder, type Basket } from './baskets'
import { claimSeats, releaseHold } from './capacity'
import { hashOf, newReference, randomToken } from './codes'
import { siteUrl } from './links'
import { offSaleAt } from './sales-close'

export interface WaitingEntry { id: string, performance_id: string, band_id: string | null, party_size: number, contact_email: string, state: string, offer_hold_id: string | null, offer_expires_at: number | null, joined_at: number }

const ENTRY = 'SELECT id, performance_id, band_id, party_size, contact_email, state, offer_hold_id, offer_expires_at, joined_at FROM box_office_waitlist_entries'
const SECOND = 1000 // not-policy: seconds to milliseconds
const LIVE = "state IN ('waiting', 'offered')"

const CLOSED = { code: 'box-office.waitlist.closed', reason: 'The waiting list for this performance has closed.', remedy: 'Choose another performance.' }
const GONE = { code: 'box-office.waitlist.offer-gone', reason: 'This offer has ended, and the seats have gone to the next person waiting.', remedy: 'Join the waiting list again, or choose another performance.' }

const seatsInWords = (n: number) => (n === 1 ? '1 seat' : `${n} seats`)

/**
 * The performance, while its waiting list takes places and seats are offered from it: switched on, on
 * sale and not yet `waiting-list.stop-before` from the start. Null otherwise. `byHand` ignores the
 * stop, as staff may still offer seats while the performance is on sale.
 */
async function listOpen(performanceId: string, at: number, byHand = false) {
  if (!await useSetting('box-office.waiting-list.enabled')) return null
  const sale = await onSaleOnline(performanceId, at).catch((error: unknown) => {
    if (isRefusal(error)) return null
    throw error
  })
  if (!sale) return null
  const stop = sale.performance.startsAt - (await useSetting('box-office.waiting-list.stop-before') as number) * SECOND
  if (!byHand && at >= stop) return null
  return { sales: sale.sales, performance: sale.performance, closes: await offSaleAt(sale.sales, sale.performance.startsAt) }
}

/** Where to join, for the booking button on a sold-out performance, or undefined when its list is closed. */
export async function waitingListLink(performanceId: string, slug: string, at = nowMs()): Promise<string | undefined> {
  return await listOpen(performanceId, at) ? `/book/${slug}/${performanceId}/waiting-list` : undefined
}

/** Free seats in each ordinary part of the house; a wheelchair space is booked, never waited for. */
async function freeByBand(performanceId: string): Promise<Map<string, number>> {
  return new Map((await availability(performanceId)).bands.filter(b => b.kind !== 'wheelchair').map(b => [b.bandId, b.free]))
}

/** The part of the house a place fits in now: its own, or for "any", the first with room. */
function fitting(free: Map<string, number>, entry: Pick<WaitingEntry, 'band_id' | 'party_size'>): string | null {
  if (entry.band_id) return (free.get(entry.band_id) ?? 0) >= entry.party_size ? entry.band_id : null
  return [...free].find(([, n]) => n >= entry.party_size)?.[0] ?? null
}

async function performanceWords(performanceId: string, startsAt: number, productionId: string) {
  const production = await getProduction(productionId)
  return { show: production.title, when: await momentInWords(startsAt), slug: production.slug, performanceId }
}

export interface JoinInput { performanceId: string, partySize: number, email: string, bandId?: string }

/**
 * Joins the list for a party the house cannot seat, and emails the address to say so. An address
 * already waiting is told nothing new, so joining never reveals who else is on the list.
 */
export async function joinWaitingList(unit: UnitView, input: JoinInput): Promise<{ joined: true }> {
  const at = nowMs()
  const open = await listOpen(input.performanceId, at)
  if (!open) refuse(CLOSED.code, CLOSED.reason, { status: 409, remedy: CLOSED.remedy })
  const cap = open.sales.maxPerOrder ?? await useSetting('box-office.orders.seat-cap') as number
  if (input.partySize > cap) refuse('box-office.order.too-many', `At most ${cap} tickets in one order.`, { status: 422, remedy: 'For a larger group, ask the box office.', fields: { partySize: 'too-many' } })
  const free = await freeByBand(input.performanceId)
  if (input.bandId && !free.has(input.bandId)) refuse('box-office.price.none', 'That part of the house is not on sale for this performance.', { status: 422, remedy: 'Reload to see what is on sale.' })
  if (fitting(free, { band_id: input.bandId ?? null, party_size: input.partySize }))
    refuse('box-office.waitlist.seats-free', 'There are seats for your party: you can book them now.', { status: 409, remedy: 'Book the seats instead.' })
  const email = input.email.trim().toLowerCase()
  if (await first(`SELECT 1 AS one FROM box_office_waitlist_entries WHERE performance_id = ? AND contact_email = ? AND ${LIVE}`, input.performanceId, email)) return { joined: true }

  const id = newId('wle')
  const leave = randomToken()
  unit.add({
    sql: 'INSERT INTO box_office_waitlist_entries (id, performance_id, band_id, party_size, contact_email, state, leave_token_hash, joined_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, \'waiting\', ?, ?, ?, ?)',
    params: [id, input.performanceId, input.bandId ?? null, input.partySize, email, await hashOf(leave), at, at, at],
  })
  const words = await performanceWords(input.performanceId, open.performance.startsAt, open.performance.productionId)
  await notifyAddress(unit, 'box-office.waiting-list-joined', {
    address: email,
    variables: { show: words.show, when: words.when, seats: seatsInWords(input.partySize), offerFor: formatDuration(await useSetting('box-office.waiting-list.offer-for') as number), leave: await siteUrl(`/book/waiting-list/${leave}`) },
    dedupeKey: `joined:${id}`,
  })
  unit.audit({ action: 'create', record: ['core.performance', input.performanceId], detail: { waitlistEntry: id, partySize: input.partySize } })
  return { joined: true }
}

/**
 * Offers a waiting place seats in `bandId`: an order with no lines and a waiting-list hold claiming
 * the party's seats until the offer lapses, in one batch. The address is emailed the offer's link.
 */
async function makeOffer(unit: UnitView, entry: WaitingEntry, { bandId, open, at }: { bandId: string, open: NonNullable<Awaited<ReturnType<typeof listOpen>>>, at: number }): Promise<void> {
  const pool = (await all<{ id: string }>('SELECT id FROM box_office_pools WHERE performance_id = ? AND band_id = ?', entry.performance_id, bandId))[0]
  if (!pool) refuse('box-office.price.none', 'That part of the house is not on sale for this performance.', { status: 409 })
  const offerFor = await useSetting('box-office.waiting-list.offer-for') as number
  const expiresAt = Math.min(at + offerFor * SECOND, open.closes)
  const orderId = newId('ord')
  const holdId = newId('hold')
  const token = randomToken()
  const currency = await useSetting('core.locale.currency') as string
  unit.add({
    sql: "INSERT INTO box_office_orders (id, reference, channel, state, signed_in, currency, total_minor, expires_at, keep, created_at, updated_at) VALUES (?, ?, 'online', 'basket', 0, ?, 0, ?, 0, ?, ?)",
    params: [orderId, newReference(), currency, expiresAt, at, at],
  })
  unit.add({ sql: "INSERT INTO box_office_holds (id, kind, order_id, created_at, updated_at) VALUES (?, 'waitlist_offer', ?, ?, ?)", params: [holdId, orderId, at, at] })
  await claimSeats(unit, { holdId, requests: [{ poolId: pool.id, quantity: entry.party_size }], expiresAt })
  unit.add({
    sql: "UPDATE box_office_waitlist_entries SET state = 'offered', offer_hold_id = ?, offer_token_hash = ?, offer_expires_at = ?, updated_at = ? WHERE id = ? AND state = 'waiting'",
    params: [holdId, await hashOf(token), expiresAt, at, entry.id],
  }).expect(1, { code: 'box-office.waitlist.not-waiting', reason: 'This place is no longer waiting for seats.', remedy: 'Reload to see the queue.' })
  const words = await performanceWords(entry.performance_id, open.performance.startsAt, open.performance.productionId)
  await notifyAddress(unit, 'box-office.waiting-list-offer', {
    address: entry.contact_email,
    variables: { show: words.show, when: words.when, seats: seatsInWords(entry.party_size), until: await momentInWords(expiresAt), link: await siteUrl(`/book/offer/${token}`) },
    dedupeKey: `offer:${holdId}`,
  })
  unit.announce('box-office.waitlist-entry.offered', { entryId: entry.id })
  unit.audit({ action: 'state', record: ['core.performance', entry.performance_id], detail: { waitlistEntry: entry.id, to: 'offered', orderId, partySize: entry.party_size, byHand: useContext().actor.kind === 'person' } })
}

/** The waiting places to offer seats to now, in queue order, each with the part of the house it fits. */
export async function offersDue(performanceId: string, at = nowMs()): Promise<{ entry: WaitingEntry, bandId: string }[]> {
  if (!await listOpen(performanceId, at)) return []
  const waiting = await all<WaitingEntry>(`${ENTRY} WHERE performance_id = ? AND state = 'waiting' ORDER BY joined_at, id`, performanceId)
  if (!waiting.length) return []
  const free = await freeByBand(performanceId)
  const due: { entry: WaitingEntry, bandId: string }[] = []
  for (const entry of waiting) {
    const bandId = fitting(free, entry)
    if (!bandId) continue
    free.set(bandId, free.get(bandId)! - entry.party_size)
    due.push({ entry, bandId })
  }
  return due
}

/** Offers one place its seats, as the sweep found them; refused if they have gone since. */
export async function offerDue(unit: UnitView, due: { entry: WaitingEntry, bandId: string }, at = nowMs()): Promise<void> {
  const open = await listOpen(due.entry.performance_id, at)
  if (!open) refuse(CLOSED.code, CLOSED.reason, { status: 409 })
  await makeOffer(unit, due.entry, { bandId: due.bandId, open, at })
}

/** Staff offer seats to a place by hand, out of turn or after automatic offers have stopped. */
export async function offerByHand(unit: UnitView, entryId: string, at = nowMs()): Promise<void> {
  const entry = await first<WaitingEntry>(`${ENTRY} WHERE id = ?`, entryId)
  if (!entry || entry.state !== 'waiting') refuse('box-office.waitlist.not-waiting', 'This place is no longer waiting for seats.', { status: 409, remedy: 'Reload to see the queue.' })
  const open = await listOpen(entry.performance_id, at, true)
  if (!open) refuse(CLOSED.code, CLOSED.reason, { status: 409 })
  const bandId = fitting(await freeByBand(entry.performance_id), entry)
  if (!bandId) refuse('box-office.waitlist.no-room', `There are not ${entry.party_size} seats free together for this place.`, { status: 409, remedy: 'Wait for seats to come back, or release a hold.' })
  await makeOffer(unit, entry, { bandId, open, at })
}

/** Ends an offer: its seats go back on sale and its empty order reads as expired. */
function endOffer(unit: UnitView, holdId: string, reason: 'expired' | 'abandoned', at: number): void {
  unit.add({ sql: "UPDATE box_office_claims SET state = 'released', released_at = ?, release_reason = ? WHERE hold_id = ? AND state = 'held'", params: [at, reason, holdId] })
  unit.add({ sql: "UPDATE box_office_orders SET state = 'expired', updated_at = ? WHERE id = (SELECT order_id FROM box_office_holds WHERE id = ? AND kind = 'waitlist_offer') AND state = 'basket'", params: [at, holdId] })
}

const BATCH = 50 // not-policy: places handled in one run of a task

export async function lapsedOffers(at = nowMs()): Promise<WaitingEntry[]> {
  return all<WaitingEntry>(`${ENTRY} WHERE state = 'offered' AND offer_expires_at <= ? ORDER BY offer_expires_at LIMIT ${BATCH}`, at)
}

/** An offer not taken in time lapses; the sweep then offers the seats to the next place. */
export function lapseOffer(unit: UnitView, entry: WaitingEntry, at = nowMs()): void {
  unit.add({ sql: "UPDATE box_office_waitlist_entries SET state = 'lapsed', updated_at = ? WHERE id = ? AND state = 'offered' AND offer_expires_at <= ?", params: [at, entry.id, at] })
    .expect(1, { code: 'box-office.waitlist.not-lapsed', reason: 'This offer has not lapsed.' })
  endOffer(unit, entry.offer_hold_id!, 'expired', at)
  unit.announce('box-office.waitlist-entry.lapsed', { entryId: entry.id })
  unit.audit({ action: 'state', record: ['core.performance', entry.performance_id], detail: { waitlistEntry: entry.id, to: 'lapsed' } })
}

/** Places still in the queue for a performance that has started, or is no longer scheduled. */
export async function closingEntries(at = nowMs()): Promise<WaitingEntry[]> {
  return all<WaitingEntry>(`${ENTRY} WHERE ${LIVE} AND performance_id IN (SELECT id FROM core_performances WHERE starts_at <= ? OR state <> 'scheduled') LIMIT ${BATCH}`, at)
}

export function closeEntry(unit: UnitView, entry: WaitingEntry, at = nowMs()): void {
  unit.add({ sql: `UPDATE box_office_waitlist_entries SET state = 'closed', updated_at = ? WHERE id = ? AND ${LIVE}`, params: [at, entry.id] })
  if (entry.offer_hold_id && entry.state === 'offered') endOffer(unit, entry.offer_hold_id, 'expired', at)
}

/** Deletes places `retention.waiting-list` after their performance, once they are out of the queue. */
export async function forgetOldEntries(unit: UnitView, at = nowMs()): Promise<void> {
  const kept = (await useSetting('box-office.retention.waiting-list') as number) * SECOND
  unit.add({ sql: `DELETE FROM box_office_waitlist_entries WHERE NOT ${LIVE} AND performance_id IN (SELECT id FROM core_performances WHERE starts_at <= ?)`, params: [at - kept] })
}

/** The performances with places waiting, for the sweep to offer seats at. */
export async function performancesWaiting(): Promise<string[]> {
  return (await all<{ performance_id: string }>("SELECT DISTINCT performance_id FROM box_office_waitlist_entries WHERE state = 'waiting'")).map(r => r.performance_id)
}

export interface OfferView {
  state: 'offered' | 'accepted' | 'lapsed' | 'left' | 'closed'
  performanceId: string
  slug: string
  show: string
  startsAt: number
  bandId: string
  seats: number
  expiresAt: number
}

/** An offer, for whoever has its link. */
export async function offerByToken(token: string, at = nowMs()): Promise<OfferView | null> {
  const row = await first<WaitingEntry & { pool_band: string, starts_at: number, production_id: string }>(
    `SELECT e.id, e.performance_id, e.party_size, e.state, e.offer_expires_at, o.band_id AS pool_band, p.starts_at, p.production_id
      FROM box_office_waitlist_entries e JOIN core_performances p ON p.id = e.performance_id
        JOIN box_office_pools o ON o.id = (SELECT c.pool_id FROM box_office_claims c WHERE c.hold_id = e.offer_hold_id LIMIT 1)
      WHERE e.offer_token_hash = ?`, await hashOf(token))
  if (!row) return null
  const production = await getProduction(row.production_id)
  const lapsed = row.state === 'offered' && row.offer_expires_at! <= at
  return { state: lapsed ? 'lapsed' : row.state as OfferView['state'], performanceId: row.performance_id, slug: production.slug, show: production.title, startsAt: row.starts_at, bandId: row.pool_band, seats: row.party_size, expiresAt: row.offer_expires_at! }
}

/**
 * Takes an offer: the tickets chosen for the held seats, up to the party's size, become a basket on
 * the offer's own order and hold, in one batch, and go on to Check and pay as any basket does.
 */
export async function acceptOffer(unit: UnitView, token: string, lines: { ticketTypeId: string, quantity: number }[]): Promise<Basket> {
  const at = nowMs()
  const entry = await first<WaitingEntry & { order_id: string, reference: string }>(
    `SELECT e.id, e.performance_id, e.party_size, e.state, e.offer_hold_id, e.offer_expires_at, h.order_id, o.reference
      FROM box_office_waitlist_entries e JOIN box_office_holds h ON h.id = e.offer_hold_id JOIN box_office_orders o ON o.id = h.order_id
      WHERE e.offer_token_hash = ?`, await hashOf(token))
  if (!entry || entry.state !== 'offered' || entry.offer_expires_at! <= at) refuse(GONE.code, GONE.reason, { status: 409, remedy: GONE.remedy })
  const view = (await offerByToken(token, at))!
  const count = lines.reduce((sum, l) => sum + l.quantity, 0)
  if (count < 1 || count > entry.party_size)
    refuse('box-office.waitlist.wrong-count', `Choose between 1 and ${entry.party_size} tickets for the seats held.`, { status: 422, remedy: 'Change how many you choose.' })
  const { sales, performance, guard } = await onSaleOnline(entry.performance_id, at)
  const plan = await planOrder({ performanceId: entry.performance_id, lines: lines.filter(l => l.quantity > 0).map(l => ({ bandId: view.bandId, ticketTypeId: l.ticketTypeId, quantity: l.quantity })) }, { channel: 'online', account: useContext().actor.accountId ?? null }, at, performance)
  const basketToken = randomToken()
  const holdFor = sales.holdMinutes !== null ? sales.holdMinutes * 60 : await useSetting('box-office.baskets.hold-for') as number // not-policy: minutes to seconds
  const expiresAt = at + holdFor * SECOND

  guard(unit)
  unit.add({ sql: "UPDATE box_office_waitlist_entries SET state = 'accepted', updated_at = ? WHERE id = ? AND state = 'offered' AND offer_expires_at > ?", params: [at, entry.id, at] }).expect(1, GONE)
  // The held seats are let go and taken again as the basket's own, in the same batch, so nobody can come between.
  releaseHold(unit, entry.offer_hold_id!, 'exchanged')
  unit.add({ sql: "UPDATE box_office_holds SET kind = 'basket', updated_at = ? WHERE id = ? AND kind = 'waitlist_offer'", params: [at, entry.offer_hold_id!] }).expect(1, GONE)
  unit.add({ sql: "UPDATE box_office_orders SET currency = ?, total_minor = ?, basket_token_hash = ?, expires_at = ?, updated_at = ? WHERE id = ? AND state = 'basket'", params: [plan.currency, plan.totalMinor, await hashOf(basketToken), expiresAt, at, entry.order_id] }).expect(1, GONE)
  const lineIds = await writeOrder(unit, plan, { orderId: entry.order_id, holdId: entry.offer_hold_id!, expiresAt, issuedBy: null }, at)
  unit.audit({ action: 'state', record: ['core.performance', entry.performance_id], detail: { waitlistEntry: entry.id, to: 'accepted', orderId: entry.order_id, tickets: count } })
  return { orderId: entry.order_id, reference: entry.reference, token: basketToken, expiresAt, currency: plan.currency, totalMinor: plan.totalMinor, lines: plan.lines.map((l, i) => ({ id: lineIds[i]!, bandId: l.bandId, ticketTypeId: l.ticketTypeId, amountMinor: plan.charged[i]! })) }
}

export interface PlaceView { state: 'waiting' | 'offered' | 'accepted' | 'lapsed' | 'left' | 'closed', show: string, startsAt: number, seats: number }

async function placeByLeaveToken(token: string): Promise<(WaitingEntry & { starts_at: number, production_id: string }) | null> {
  return first(`SELECT e.id, e.performance_id, e.party_size, e.state, e.offer_hold_id, p.starts_at, p.production_id FROM box_office_waitlist_entries e
    JOIN core_performances p ON p.id = e.performance_id WHERE e.leave_token_hash = ?`, await hashOf(token))
}

/** A place on the list, for whoever has the link in its joining email. */
export async function placeByToken(token: string): Promise<PlaceView | null> {
  const place = await placeByLeaveToken(token)
  if (!place) return null
  return { state: place.state as PlaceView['state'], show: (await getProduction(place.production_id)).title, startsAt: place.starts_at, seats: place.party_size }
}

/** Leaves the list. An offer still open is given up, and its seats go to the next place. */
export async function leaveWaitingList(unit: UnitView, token: string, at = nowMs()): Promise<{ state: 'left' }> {
  const place = await placeByLeaveToken(token)
  if (!place) refuse('box-office.waitlist.not-found', 'This link does not open a place on a waiting list.', { status: 404 })
  if (place.state === 'left') return { state: 'left' }
  if (place.state !== 'waiting' && place.state !== 'offered') refuse('box-office.waitlist.not-waiting', 'This place is no longer waiting for seats.', { status: 409, remedy: 'Reload to see where it stands.' })
  unit.add({ sql: `UPDATE box_office_waitlist_entries SET state = 'left', updated_at = ? WHERE id = ? AND ${LIVE}`, params: [at, place.id] })
    .expect(1, { code: 'box-office.waitlist.not-waiting', reason: 'This place is no longer waiting for seats.' })
  if (place.state === 'offered') endOffer(unit, place.offer_hold_id!, 'abandoned', at)
  unit.audit({ action: 'state', record: ['core.performance', place.performance_id], detail: { waitlistEntry: place.id, to: 'left' } })
  return { state: 'left' }
}

export interface QueueRow { id: string, email: string, partySize: number, bandId: string | null, state: string, joinedAt: number, offerExpiresAt: number | null }

/** The queue for one performance, for staff: everyone still waiting or offered, then the rest, newest first. */
export async function queueOf(performanceId: string): Promise<QueueRow[]> {
  const rows = await all<WaitingEntry>(`${ENTRY} WHERE performance_id = ? ORDER BY CASE WHEN ${LIVE} THEN 0 ELSE 1 END, CASE WHEN ${LIVE} THEN joined_at ELSE -updated_at END, id`, performanceId)
  return rows.map(r => ({ id: r.id, email: r.contact_email, partySize: r.party_size, bandId: r.band_id, state: r.state, joinedAt: r.joined_at, offerExpiresAt: r.state === 'offered' ? r.offer_expires_at : null }))
}

/** Runs `work` in a unit of its own, so one place that fails stops that place and not the run. */
async function each<T>(items: T[], work: (unit: UnitView, item: T) => void | Promise<void>): Promise<void> {
  for (const item of items) {
    try {
      const unit = createUnit()
      await work(unit.view(), item)
      await unit.commit()
    }
    catch (error) {
      if (!isRefusal(error)) log.warn('box-office.waiting-list-failed', { error: String((error as Error)?.message ?? error) })
    }
  }
}

/**
 * Moves the waiting list on (part 5, the task box-office.sweep-holds): closes the places of performances
 * that have started, lapses offers not taken, makes the offers now due, then forgets old places.
 * `performanceIds` limits the offers to those performances, as after a release of reservations.
 */
export async function moveWaitingList(performanceIds?: string[]): Promise<void> {
  const at = nowMs()
  await each(await closingEntries(at), (unit, entry) => closeEntry(unit, entry, at))
  await each(await lapsedOffers(at), (unit, entry) => lapseOffer(unit, entry, at))
  for (const performanceId of performanceIds ?? await performancesWaiting())
    await each(await offersDue(performanceId, at), (unit, due) => offerDue(unit, due, at))
  if (!performanceIds) await each([at], (unit, now) => forgetOldEntries(unit, now))
}

/** Whether a performance's waiting list takes places now. */
export async function waitingListOpen(performanceId: string): Promise<boolean> {
  return !!await listOpen(performanceId, nowMs())
}

const PAGE = 500 // not-policy: subjects a page, as Communications pages its own

export async function waitingCount(performanceId: string): Promise<number> {
  return (await first<{ n: number }>(`SELECT count(*) AS n FROM box_office_waitlist_entries WHERE performance_id = ? AND ${LIVE}`, performanceId))!.n
}

/** The addresses still waiting or offered seats, a page at a time in id order, so a snapshot is stable. */
export async function waitingPage(performanceId: string, cursor: string | null): Promise<{ subjects: { email: string }[], next: string | null }> {
  const rows = await all<{ id: string, contact_email: string }>(`SELECT id, contact_email FROM box_office_waitlist_entries WHERE performance_id = ? AND ${LIVE} AND id > ? ORDER BY id LIMIT ?`, performanceId, cursor ?? '', PAGE + 1)
  const taken = rows.slice(0, PAGE)
  return { subjects: taken.map(r => ({ email: r.contact_email })), next: rows.length > PAGE ? taken.at(-1)!.id : null }
}
