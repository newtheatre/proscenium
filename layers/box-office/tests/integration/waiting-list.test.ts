// The waiting list (BO-60, BO-61, with BO-06's sold-out link and R-6's offer of released seats; part 3,
// "The waiting list"): joining only when the party cannot be seated, offers in queue order skipping a
// party too large, taking an offer as a basket, lapsing to the next place, leaving, closing and forgetting.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { advanceClock, changeSetting, createUnit, nowMs, openSpecial, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { inContext, person, rows } from '../../../../tests/integration/helpers'
import sweepHolds from '../../server/tasks/sweep-holds'
import releaseReservations from '../../server/tasks/release-reservations'
import bookingAction from '../../server/contributions/core.booking-action/box-office'
import waitingSource from '../../server/contributions/communications.audience-source/waiting-list-of-performance'
import { buy, house, NOV_16, ready, req, type House } from './stage'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const count = async (sql: string, ...params: unknown[]) => (await rows<{ n: number }>(sql, ...params))[0]!.n
const claimed = async (h: House) => (await rows<{ claimed: number }>('SELECT claimed FROM box_office_pools WHERE performance_id = ?', h.performanceId))[0]!.claimed
const entry = async (email: string) => (await rows<Record<string, any>>('SELECT * FROM box_office_waitlist_entries WHERE contact_email = ? ORDER BY joined_at DESC LIMIT 1', email))[0]!
const runTask = (task: unknown) => inContext(() => (task as () => Promise<void>)(), { kind: 'job' })
const staff = person(['box-office.waitlist.manage'])
const nobody = person([])

async function set(key: string, value: unknown): Promise<void> {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), key, value, { reason: 'test', confirm: true })
    await unit.commit()
  })
}

const join = (h: House, email: string, partySize: number, bandId?: string) =>
  req('POST', `/api/box-office/book/performances/${h.performanceId}/waiting-list`, { email, partySize, ...(bandId ? { bandId } : {}) }, null)

/** The token at the end of the link in the latest message of this type to this address. */
async function linkIn(type: string, address: string): Promise<string> {
  const [row] = await rows<{ sealed_variables: string }>('SELECT sealed_variables FROM core_notifications WHERE type_key = ? AND address = ? ORDER BY created_at DESC, id DESC LIMIT 1', type, address)
  if (!row) throw new Error(`no ${type} to ${address}`)
  const sealed = JSON.parse((await inContext(() => openSpecial(row.sealed_variables)))!) as Record<string, string>
  const link = sealed.link ?? sealed.leave!
  return link.slice(link.lastIndexOf('/') + 1)
}

/** A house of `capacity` seats sold out by one basket, which lapses after the basket's hold. */
async function soldOut(capacity: number) {
  const h = await house(capacity)
  const made = await buy(h, capacity)
  if (!made.ok) throw new Error(made.code)
  return { h, basket: made.basket }
}

let n = 0
const address = (name: string) => `${name}${++n}@example.org`

beforeAll(async () => {
  setClock(NOV_16)
  await ready()
})
beforeEach(() => resetRateLimits())

describe('joining', () => {
  it('is only for a party the house cannot seat, and confirms the place by email', async () => {
    const h = await house(3)
    const early = address('early')
    const refused = await join(h, early, 2)
    expect(refused.status).toBe(409)
    expect(refused.body.code).toBe('box-office.waitlist.seats-free')
    expect((await buy(h, 2)).ok).toBe(true)
    // One seat is left: a party of one is sent to buy it, a party of two may wait.
    expect((await join(h, early, 1)).body.code).toBe('box-office.waitlist.seats-free')
    const joined = await join(h, early, 2)
    expect(joined.status, JSON.stringify(joined.body)).toBe(200)
    expect(await entry(early)).toMatchObject({ state: 'waiting', party_size: 2, performance_id: h.performanceId })
    expect(await count("SELECT count(*) AS n FROM core_notifications WHERE type_key = 'box-office.waiting-list-joined' AND address = ?", early)).toBe(1)
    // Joining again says the same and sends nothing more, so it never tells who is on the list.
    expect((await join(h, early, 2)).status).toBe(200)
    expect(await count('SELECT count(*) AS n FROM box_office_waitlist_entries WHERE contact_email = ?', early)).toBe(1)
    expect(await count("SELECT count(*) AS n FROM core_notifications WHERE type_key = 'box-office.waiting-list-joined' AND address = ?", early)).toBe(1)
  })

  it('refuses a party over the order cap, and a list switched off', async () => {
    const { h } = await soldOut(2)
    expect((await join(h, address('big'), 9)).status).toBe(422)
    await set('box-office.waiting-list.enabled', false)
    expect((await join(h, address('off'), 2)).body.code).toBe('box-office.waitlist.closed')
    expect((await req('GET', `/api/box-office/book/performances/${h.performanceId}/waiting-list`, undefined, null)).body).toEqual({ open: false })
    await set('box-office.waiting-list.enabled', true)
    expect((await req('GET', `/api/box-office/book/performances/${h.performanceId}/waiting-list`, undefined, null)).body).toEqual({ open: true })
  })

  it('shows on the booking button of a sold-out performance while the list takes places (BO-06)', async () => {
    const { h } = await soldOut(2)
    const subject = { id: h.performanceId, productionId: h.productionId, startsAt: Date.UTC(2027, 2, 1, 19, 30), endsAt: Date.UTC(2027, 2, 1, 22), capacity: 2 }
    const answer = (await inContext(() => bookingAction.actions([subject])))[h.performanceId]!
    expect(answer.state).toBe('sold-out')
    expect(answer.waitingList).toMatch(new RegExp(`/book/[^/]+/${h.performanceId}/waiting-list$`))
    await set('box-office.waiting-list.enabled', false)
    expect((await inContext(() => bookingAction.actions([subject])))[h.performanceId]!.waitingList).toBeUndefined()
    await set('box-office.waiting-list.enabled', true)
  })
})

describe('offers', () => {
  it('go to the earliest place that fits, skipping a party too large, and hold the seats', async () => {
    const { h } = await soldOut(2)
    const big = address('big')
    const pair = address('pair')
    const single = address('single')
    await join(h, big, 3)
    advanceClock(1000)
    await join(h, pair, 2)
    advanceClock(1000)
    await join(h, single, 1)
    // The basket lapses: its two seats come back and the sweep offers them.
    advanceClock(11 * MINUTE)
    await runTask(sweepHolds)
    expect((await entry(big)).state).toBe('waiting')
    expect(await entry(pair)).toMatchObject({ state: 'offered', offer_expires_at: nowMs() + 2 * HOUR })
    expect((await entry(single)).state).toBe('waiting')
    expect(await claimed(h)).toBe(2)
    expect(await count("SELECT count(*) AS n FROM core_events WHERE name = 'box-office.waitlist-entry.offered'")).toBeGreaterThan(0)
    const offer = await req('POST', '/api/box-office/waiting-list/offer', { token: await linkIn('box-office.waiting-list-offer', pair) }, null)
    expect(offer.body).toMatchObject({ state: 'offered', seats: 2, performanceId: h.performanceId, bandId: h.bandId })
    // The offer's seats are not for sale to anyone else.
    expect((await buy(h, 1)).ok).toBe(false)
  })

  it('becomes a basket when taken, keeping the seats; fewer tickets let the rest go', async () => {
    const { h } = await soldOut(3)
    const trio = address('trio')
    await join(h, trio, 3)
    advanceClock(11 * MINUTE)
    await runTask(sweepHolds)
    const token = await linkIn('box-office.waiting-list-offer', trio)
    const taken = await req('POST', '/api/box-office/waiting-list/offer/accept', { token, lines: [{ ticketTypeId: h.fullId, quantity: 1 }, { ticketTypeId: h.concessionId, quantity: 1 }] }, null)
    expect(taken.status, JSON.stringify(taken.body)).toBe(200)
    expect(taken.body).toMatchObject({ totalMinor: 2000, lines: [{ amountMinor: 1200 }, { amountMinor: 800 }] })
    expect((await entry(trio)).state).toBe('accepted')
    expect(await claimed(h)).toBe(2)
    const basket = await req('GET', `/api/box-office/baskets/${taken.body.orderId}`, undefined, null, { 'x-basket-token': taken.body.token })
    expect(basket.body).toMatchObject({ state: 'basket', totalMinor: 2000 })
    // The offer is used: taking it again is refused, and its page says so.
    expect((await req('POST', '/api/box-office/waiting-list/offer/accept', { token, lines: [{ ticketTypeId: h.fullId, quantity: 1 }] }, null)).body.code).toBe('box-office.waitlist.offer-gone')
    expect((await req('POST', '/api/box-office/waiting-list/offer', { token }, null)).body.state).toBe('accepted')
  })

  it('refuses more tickets than the seats held', async () => {
    const { h } = await soldOut(2)
    const pair = address('pair')
    await join(h, pair, 2)
    advanceClock(11 * MINUTE)
    await runTask(sweepHolds)
    const token = await linkIn('box-office.waiting-list-offer', pair)
    expect((await req('POST', '/api/box-office/waiting-list/offer/accept', { token, lines: [{ ticketTypeId: h.fullId, quantity: 3 }] }, null)).body.code).toBe('box-office.waitlist.wrong-count')
  })

  it('lapses when not taken in time, and the seats go to the next place', async () => {
    const { h } = await soldOut(2)
    const first = address('first')
    const second = address('second')
    await join(h, first, 2)
    advanceClock(1000)
    await join(h, second, 2)
    advanceClock(11 * MINUTE)
    await runTask(sweepHolds)
    const token = await linkIn('box-office.waiting-list-offer', first)
    expect((await entry(second)).state).toBe('waiting')
    advanceClock(2 * HOUR)
    await runTask(sweepHolds)
    expect((await entry(first)).state).toBe('lapsed')
    expect((await entry(second)).state).toBe('offered')
    expect(await claimed(h)).toBe(2)
    expect(await count("SELECT count(*) AS n FROM core_events WHERE name = 'box-office.waitlist-entry.lapsed'")).toBeGreaterThan(0)
    expect((await req('POST', '/api/box-office/waiting-list/offer/accept', { token, lines: [{ ticketTypeId: h.fullId, quantity: 2 }] }, null)).body.code).toBe('box-office.waitlist.offer-gone')
    // The lapsed offer's empty order is expired, and was never offered to the basket sweep's listeners.
    expect(await count("SELECT count(*) AS n FROM box_office_orders o JOIN box_office_holds k ON k.order_id = o.id WHERE k.kind = 'waitlist_offer' AND o.state = 'basket' AND o.expires_at <= ?", nowMs())).toBe(0)
  })

  it('stop the set time before curtain, when seats that come back simply go on sale', async () => {
    const soon = NOV_16 + 3 * HOUR
    setClock(NOV_16)
    const h = await house(2, { startsAt: soon })
    const made = await buy(h, 2)
    if (!made.ok) throw new Error(made.code)
    const late = address('late')
    expect((await join(h, late, 2)).status).toBe(200)
    advanceClock(70 * MINUTE)
    await runTask(sweepHolds)
    expect((await entry(late)).state).toBe('waiting')
    expect(await claimed(h)).toBe(0)
    expect((await join(h, address('later'), 2)).body.code).toBe('box-office.waitlist.closed')
    // Staff may still offer by hand.
    const queue = await req('GET', `/api/box-office/performances/${h.performanceId}/waiting-list`, undefined, staff)
    expect(queue.body.entries.map((e: { email: string }) => e.email)).toEqual([late])
    expect((await req('POST', `/api/box-office/performances/${h.performanceId}/waiting-list/${queue.body.entries[0].id}/offer`, {}, nobody)).status).toBe(403)
    const byHand = await req('POST', `/api/box-office/performances/${h.performanceId}/waiting-list/${queue.body.entries[0].id}/offer`, {}, staff)
    expect(byHand.status, JSON.stringify(byHand.body)).toBe(200)
    expect((await entry(late)).state).toBe('offered')
    // Curtain: every place still in the queue closes, and the offer's seats go back.
    advanceClock(2 * HOUR)
    await runTask(sweepHolds)
    expect((await entry(late)).state).toBe('closed')
    expect(await claimed(h)).toBe(0)
    setClock(NOV_16)
  })

  it('are made from reservations released before the start (R-6)', async () => {
    const soon = NOV_16 + 5 * HOUR
    setClock(NOV_16)
    await set('box-office.reservations.confirm-email', false)
    await set('box-office.reservations.release-before', 4 * 3600)
    const h = await house(2, { startsAt: soon })
    const made = await buy(h, 2)
    if (!made.ok) throw new Error(made.code)
    const reserved = await req('POST', `/api/box-office/baskets/${made.basket.orderId}/reserve`, { expectedTotalMinor: made.basket.totalMinor, email: address('reserver'), name: 'Res Erver' }, null, { 'x-basket-token': made.basket.token })
    expect(reserved.body.state, JSON.stringify(reserved.body)).toBe('reserved')
    const waiting = address('waiting')
    await join(h, waiting, 2)
    advanceClock(HOUR)
    await runTask(releaseReservations)
    expect((await entry(waiting)).state).toBe('offered')
    await set('box-office.reservations.release-before', 600)
    setClock(NOV_16)
  })
})

describe('leaving', () => {
  it('takes the place off the list, and gives up an open offer', async () => {
    const { h } = await soldOut(2)
    const leaver = address('leaver')
    const next = address('next')
    await join(h, leaver, 2)
    advanceClock(1000)
    await join(h, next, 2)
    const token = await linkIn('box-office.waiting-list-joined', leaver)
    expect((await req('POST', '/api/box-office/waiting-list/place', { token }, null)).body).toMatchObject({ state: 'waiting', seats: 2 })
    advanceClock(11 * MINUTE)
    await runTask(sweepHolds)
    expect((await entry(leaver)).state).toBe('offered')
    expect((await req('POST', '/api/box-office/waiting-list/leave', { token }, null)).body).toEqual({ state: 'left' })
    expect((await entry(leaver)).state).toBe('left')
    expect(await claimed(h)).toBe(0)
    // Leaving twice is no error; the next sweep offers the seats on.
    expect((await req('POST', '/api/box-office/waiting-list/leave', { token }, null)).status).toBe(200)
    await runTask(sweepHolds)
    expect((await entry(next)).state).toBe('offered')
  })
})

describe('the people waiting', () => {
  it('are an audience of addresses for a notice about the performance, without those who left', async () => {
    const { h } = await soldOut(2)
    const one = address('one')
    const two = address('two')
    await join(h, one, 2)
    await join(h, two, 1)
    await req('POST', '/api/box-office/waiting-list/leave', { token: await linkIn('box-office.waiting-list-joined', two) }, null)
    expect(waitingSource.notices).toBe(true)
    expect(await inContext(() => waitingSource.count({ performance: h.performanceId }))).toBe(1)
    expect(await inContext(() => waitingSource.page({ performance: h.performanceId }, null))).toEqual({ subjects: [{ email: one }], next: null })
  })

  it('are forgotten the set time after the performance', async () => {
    const soon = NOV_16 + 4 * HOUR
    setClock(NOV_16)
    const h = await house(1, { startsAt: soon })
    expect((await buy(h, 1)).ok).toBe(true)
    const gone = address('gone')
    await join(h, gone, 1)
    advanceClock(5 * HOUR)
    await runTask(sweepHolds)
    expect((await entry(gone)).state).toBe('closed')
    advanceClock(31 * 24 * HOUR)
    await runTask(sweepHolds)
    expect(await count('SELECT count(*) AS n FROM box_office_waitlist_entries WHERE contact_email = ?', gone)).toBe(0)
    setClock(NOV_16)
  })
})

describe('the settings', () => {
  it('refuse an offer that would outlive the sale', async () => {
    await expect(set('box-office.waiting-list.offer-for', 5 * 3600)).rejects.toMatchObject({ code: expect.stringContaining('rule') })
  })
})
