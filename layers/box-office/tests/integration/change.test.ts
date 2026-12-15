// Cancelling, rescheduling or moving a performance with bookings (BO-52, BO-53; R-11): the core's
// change is refused until a decision is recorded, asked for in the window making the change; the
// change's event then carries the decision out, one job per booking, and every ticket holder is told. A decision is used once,
// and only for the kind of change it was made for. A capacity below the seats taken is refused. A payment in flight when
// the performance is cancelled is refunded, never confirmed.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { listTerms } from '#modules/core'
import { addAttempt } from '../../../payments/server/answers'
import { openSession, recordAnswer } from '../../../payments/server/services'
import { world } from '../../../../tests/fixtures/modules/cardco/server/contributions/payments.provider/cardco'
import { deliver, env, inContext, person, rows, setModule } from '../../../../tests/integration/helpers'
import { buy, house, NOV_16, ready, req, say, type House } from './stage'

const manager = person(['box-office.performance.manage'])
const seller = person(['payments.session.open', 'payments.attempt.attest', 'box-office.order.view', 'box-office.order.sell', 'box-office.order.take-payment'])
const programmer = person(['core.performance.cancel', 'core.performance.schedule'])
let card: string
let cash: string
let illness: string
let guests = 0

function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}

/** A card payment started online and not yet answered. */
async function paying(h: House, quantity: number) {
  const made = await buy(h, quantity)
  if (!made.ok) throw new Error(made.code)
  const b = made.basket
  const started = await req('POST', `/api/box-office/baskets/${b.orderId}/checkout`, { expectedTotalMinor: b.totalMinor, email: `change${++guests}@example.org`, name: 'Changed Guest' }, null, { 'x-basket-token': b.token })
  expect(started.body.state, JSON.stringify(started.body)).toBe('awaiting_payment')
  const attemptId = await commit(async unit => addAttempt(unit.view(), { intentId: started.body.intentId, providerAccountId: card, method: 'card_online', amountMinor: b.totalMinor }).id)
  return { orderId: b.orderId as string, attemptId }
}

const succeeded = (attemptId: string) => inContext(() => recordAnswer(attemptId, { state: 'succeeded', providerRef: `cc_${attemptId}` }, { kind: 'poll' }))

async function paid(h: House, quantity: number) {
  const { orderId, attemptId } = await paying(h, quantity)
  expect(await succeeded(attemptId)).toMatchObject({ settled: true })
  return orderId
}

async function reserved(h: House, quantity: number) {
  const made = await buy(h, quantity)
  if (!made.ok) throw new Error(made.code)
  const done = await req('POST', `/api/box-office/baskets/${made.basket.orderId}/reserve`, { expectedTotalMinor: made.basket.totalMinor, email: `change${++guests}@example.org`, name: 'Reserving Guest' }, null, { 'x-basket-token': made.basket.token })
  expect(done.body.state, JSON.stringify(done.body)).toBe('reserved')
  return made.basket.orderId
}

const state = async (orderId: string) => (await rows<{ state: string }>('SELECT state FROM box_office_orders WHERE id = ?', orderId))[0]!.state
const told = async (type: string, orderId: string) => (await rows('SELECT id FROM core_notifications WHERE type_key = ? AND subject_id = ?', type, orderId)).length
const sent = async (type: string, orderId: string) => JSON.parse((await rows<{ payload: string }>('SELECT payload FROM core_notifications WHERE type_key = ? AND subject_id = ?', type, orderId))[0]!.payload)
const cancel = (h: House) => req('POST', `/api/core/performances/${h.performanceId}/cancel`, { reasonTermId: illness }, programmer)
const decide = (h: House, decision: string, kind = 'cancel') => req('POST', `/api/box-office/performances/${h.performanceId}/change/${kind}`, { decision }, manager)

beforeAll(async () => {
  setClock(NOV_16)
  resetRateLimits()
  await ready()
  await setModule('cardco', true)
  card = newId('ppa')
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cardco', 'CardCo', '[\"online\"]', 'live', 1, ?, ?)").bind(card, NOV_16, NOV_16).run()
  await env.DB.prepare("UPDATE payments_provider_accounts SET active = 1 WHERE provider = 'cash'").run()
  cash = (await rows<{ id: string }>("SELECT id FROM payments_provider_accounts WHERE provider = 'cash'"))[0]!.id
  await commit(unit => openSession(unit.view(), { accountId: seller.accountId!, pointLabel: 'Desk', floatMinor: 0 }))
  await commit(async (unit) => {
    await changeSetting(unit.view(), 'box-office.reservations.confirm-email', false, { reason: 'test', confirm: true })
    await changeSetting(unit.view(), 'box-office.checkout.payment-timing', 'buyer-chooses', { reason: 'test', confirm: true })
  })
  world.refundAnswer = { state: 'succeeded', providerRef: 're_change' }
  illness = (await inContext(() => listTerms('core.cancel-reason'))).find(t => t.slug === 'illness')!.id
})

describe('a performance with bookings', () => {
  it('is not cancelled until a decision is recorded, and then every booking is cancelled and refunded', async () => {
    const h = await house(10)
    const bought = await paid(h, 2)
    const kept = await reserved(h, 1)

    const refused = await cancel(h)
    expect(refused.status).toBe(409)
    expect(refused.body).toMatchObject({ code: 'box-office.change.decision-needed' })
    // The refusal carries the question the cancel window asks, and keeping is no answer to a cancellation.
    // Only someone who may answer is asked.
    expect((await req('GET', `/api/core/performances/${h.performanceId}/impact?kind=cancel`, undefined, programmer)).body.refusal).toMatchObject({ code: 'box-office.change.decision-needed', question: null })
    const both = person(['core.performance.cancel', 'core.performance.schedule', 'box-office.performance.manage'])
    const asked = await req('GET', `/api/core/performances/${h.performanceId}/impact?kind=cancel`, undefined, both)
    expect(asked.body.refusal.question).toMatchObject({ field: 'decision', post: `/api/box-office/performances/${h.performanceId}/change/cancel` })
    expect(asked.body.refusal.question.options.map((o: { value: string }) => o.value)).toEqual(['refund_all', 'offer_exchange'])
    const moving = await req('GET', `/api/core/performances/${h.performanceId}/impact?kind=reschedule`, undefined, both)
    expect(moving.body.refusal.question.options.map((o: { value: string }) => o.value)).toEqual(['refund_all', 'offer_exchange', 'keep'])
    expect(moving.body.refusal.question.post).toBe(`/api/box-office/performances/${h.performanceId}/change/reschedule`)
    const seen = await req('GET', `/api/box-office/performances/${h.performanceId}/change`, undefined, manager)
    expect(seen.body).toMatchObject({ bookings: 1, tickets: 2, paidMinor: 2400, reservations: 1, reservedTickets: 1, decision: null })
    expect((await req('GET', `/api/box-office/performances/${h.performanceId}/change`, undefined, person([]))).status).toBe(403)

    // Keeping the bookings is no answer to a cancellation.
    expect((await decide(h, 'keep')).status).toBe(200)
    expect((await cancel(h)).body.code).toBe('box-office.change.decision-needed')

    expect((await decide(h, 'refund_all')).status).toBe(200)
    const done = await cancel(h)
    expect(done.status, JSON.stringify(done.body)).toBe(200)
    await deliver()
    expect(await state(bought)).toBe('cancelled')
    expect(await state(kept)).toBe('cancelled')
    expect(await rows("SELECT t.id FROM box_office_tickets t JOIN box_office_order_lines l ON l.id = t.order_line_id WHERE l.order_id = ? AND t.void_reason = 'performance_cancelled'", bought)).toHaveLength(2)
    const [refund] = await rows<{ amount_minor: number, state: string, requested_by: string | null }>('SELECT r.amount_minor, r.state, r.requested_by FROM payments_refunds r JOIN payments_intent_parts p ON p.id = r.part_id WHERE p.owner_record = ?', bought)
    expect(refund).toMatchObject({ amount_minor: 2400, state: 'succeeded', requested_by: null })
    expect(await told('box-office.performance-cancelled', bought)).toBe(1)
    expect(await told('box-office.performance-cancelled', kept)).toBe(1)
    expect(await sent('box-office.performance-cancelled', bought)).toMatchObject({ what: say('box-office.email.what.cancelled'), money: expect.stringMatching(new RegExp(`^${say('box-office.email.cancelled.paid')} `)) })
    expect(await sent('box-office.performance-cancelled', kept)).toMatchObject({ money: say('box-office.email.cancelled.reserved') })
    expect((await rows<{ state: string, change_decision: string | null }>('SELECT state, change_decision FROM box_office_performance_sales WHERE performance_id = ?', h.performanceId))[0]).toMatchObject({ state: 'closed', change_decision: null })
  })

  it('keeps the bookings when rescheduled, tells the ticket holders, and asks again for the next change', async () => {
    const h = await house(10)
    const bought = await paid(h, 1)
    const [p] = await rows<{ starts_at: number, ends_at: number }>('SELECT starts_at, ends_at FROM core_performances WHERE id = ?', h.performanceId)
    const later = { startsAt: p!.starts_at + 3_600_000, endsAt: p!.ends_at + 3_600_000 }
    expect((await req('PATCH', `/api/core/performances/${h.performanceId}`, later)).body.code).toBe('box-office.change.decision-needed')
    await decide(h, 'keep', 'reschedule')
    const moved = await req('PATCH', `/api/core/performances/${h.performanceId}`, later)
    expect(moved.status, JSON.stringify(moved.body)).toBe(200)
    await deliver()
    expect(await state(bought)).toBe('confirmed')
    expect(await told('box-office.performance-changed', bought)).toBe(1)
    expect(await sent('box-office.performance-changed', bought)).toMatchObject({
      what: say('box-office.email.what.rescheduled'),
      now: expect.stringMatching(new RegExp(`^${say('box-office.email.change.now', { when: '.+', place: '.+' })}$`)),
      next: say('box-office.email.change.keep'),
    })
    expect((await req('PATCH', `/api/core/performances/${h.performanceId}`, { startsAt: later.startsAt + 3_600_000, endsAt: later.endsAt + 3_600_000 })).body.code).toBe('box-office.change.decision-needed')
  })

  it('carries out one decision once when one edit both reschedules and moves the performance', async () => {
    const [refunded, kept] = [await house(10), await house(10)]
    const [one, two] = [await paid(refunded, 1), await paid(kept, 1)]
    const edit = async (h: House) => {
      const [p] = await rows<{ starts_at: number, ends_at: number }>('SELECT starts_at, ends_at FROM core_performances WHERE id = ?', h.performanceId)
      const venue = await req('POST', '/api/core/venues', { name: `Elsewhere ${++guests}` })
      return { startsAt: p!.starts_at + 3_600_000, endsAt: p!.ends_at + 3_600_000, venueId: venue.body.venueId, spaceId: venue.body.spaceId }
    }
    const away = await edit(refunded)
    expect((await req('PATCH', `/api/core/performances/${refunded.performanceId}`, away)).body.code).toBe('box-office.change.decision-needed')
    await decide(refunded, 'refund_all', 'move')
    expect((await req('PATCH', `/api/core/performances/${refunded.performanceId}`, away)).status).toBe(200)
    await decide(kept, 'keep', 'reschedule')
    const moved = await req('PATCH', `/api/core/performances/${kept.performanceId}`, await edit(kept))
    expect(moved.status, JSON.stringify(moved.body)).toBe(200)
    await deliver()

    expect(await state(one)).toBe('cancelled')
    expect(await told('box-office.performance-changed', one)).toBe(0)
    expect(await state(two)).toBe('confirmed')
    expect(await told('box-office.performance-changed', two)).toBe(1)
    expect(await sent('box-office.performance-changed', two)).toMatchObject({ what: say('box-office.email.what.rescheduled-and-moved'), next: say('box-office.email.change.keep') })
  })

  it('asks again when a decision was made for another kind of change, and audits who decided', async () => {
    const h = await house(10)
    const bought = await paid(h, 1)
    // Refund everyone was chosen for a cancellation that was never made.
    expect((await decide(h, 'refund_all')).status).toBe(200)
    const [audit] = await rows<{ actor_account_id: string, detail: string }>("SELECT actor_account_id, detail FROM core_audit WHERE record_type = 'core.performance' AND record_id = ? AND module_id = 'box-office' AND json_extract(detail, '$.decision') IS NOT NULL", h.performanceId)
    expect(audit).toMatchObject({ actor_account_id: manager.accountId })
    expect(JSON.parse(audit!.detail)).toEqual({ decision: 'refund_all', kind: 'cancel' })

    const [p] = await rows<{ starts_at: number, ends_at: number }>('SELECT starts_at, ends_at FROM core_performances WHERE id = ?', h.performanceId)
    const later = { startsAt: p!.starts_at + 3_600_000, endsAt: p!.ends_at + 3_600_000 }
    expect((await req('PATCH', `/api/core/performances/${h.performanceId}`, later)).body.code).toBe('box-office.change.decision-needed')
    expect((await req('GET', `/api/core/performances/${h.performanceId}/impact?kind=reschedule`, undefined, programmer)).body.lines.join(' ')).not.toContain('refund every booking')
    await decide(h, 'keep', 'reschedule')
    expect((await req('PATCH', `/api/core/performances/${h.performanceId}`, later)).status).toBe(200)
    await deliver()
    expect(await state(bought)).toBe('confirmed')
  })

  it('offers an exchange on a cancellation: paid bookings are kept and told, reservations cancelled', async () => {
    const h = await house(10)
    const bought = await paid(h, 1)
    const kept = await reserved(h, 1)
    await decide(h, 'offer_exchange')
    expect((await cancel(h)).status).toBe(200)
    await deliver()
    expect(await state(bought)).toBe('confirmed')
    expect(await told('box-office.performance-changed', bought)).toBe(1)
    expect(await sent('box-office.performance-changed', bought)).toMatchObject({
      what: say('box-office.email.what.cancelled'),
      now: expect.stringMatching(new RegExp(`^${say('box-office.email.change.was', { when: '.+', place: '.+' })}$`)),
      next: say('box-office.email.change.offer-cancelled'),
    })
    expect(await state(kept)).toBe('cancelled')
  })

  it('refunds a card payment that was in flight when the performance was cancelled, and issues no tickets', async () => {
    const h = await house(10)
    const { orderId, attemptId } = await paying(h, 2)
    await decide(h, 'refund_all')
    expect((await cancel(h)).status).toBe(200)
    await deliver()
    expect(await state(orderId)).toBe('awaiting_payment')

    expect(await succeeded(attemptId)).toMatchObject({ settled: false, unfulfilled: true })
    await deliver()
    expect(await state(orderId)).toBe('expired')
    expect(await rows('SELECT t.id FROM box_office_tickets t JOIN box_office_order_lines l ON l.id = t.order_line_id WHERE l.order_id = ?', orderId)).toHaveLength(0)
    const [refund] = await rows<{ amount_minor: number, state: string }>('SELECT r.amount_minor, r.state FROM payments_refunds r JOIN payments_intent_parts p ON p.id = r.part_id WHERE p.owner_record = ?', orderId)
    expect(refund).toMatchObject({ amount_minor: 2400, state: 'succeeded' })
  })

  it('refunds a reservation being paid at the desk when the performance was cancelled, and cancels the reservation', async () => {
    const h = await house(10)
    const orderId = await reserved(h, 1)
    const sale = await req('POST', '/api/payments/till/sale', { panels: [{ basket: 'box-office', input: { orderId, expectedTotalMinor: 1200 } }] }, seller)
    expect(sale.status, JSON.stringify(sale.body)).toBe(200)
    const attemptId = await commit(async unit => addAttempt(unit.view(), { intentId: sale.body.intentId, providerAccountId: cash, method: 'cash', amountMinor: 1200 }).id)
    await decide(h, 'refund_all')
    expect((await cancel(h)).status).toBe(200)
    await deliver()
    expect(await state(orderId)).toBe('awaiting_payment')

    expect(await inContext(() => recordAnswer(attemptId, { state: 'succeeded' }, { kind: 'person' }))).toMatchObject({ settled: false, unfulfilled: true })
    await deliver()
    expect(await state(orderId)).toBe('cancelled')
    expect(await rows("SELECT t.id FROM box_office_tickets t JOIN box_office_order_lines l ON l.id = t.order_line_id WHERE l.order_id = ? AND t.state = 'valid'", orderId)).toHaveLength(0)
    expect(await rows("SELECT c.id FROM box_office_claims c JOIN box_office_holds h ON h.id = c.hold_id WHERE h.order_id = ? AND c.state IN ('held', 'confirmed')", orderId)).toHaveLength(0)
    expect(await told('box-office.performance-cancelled', orderId)).toBe(1)
  })

  it('lets a performance with no bookings change freely, but never below the seats taken', async () => {
    const empty = await house(10)
    expect((await cancel(empty)).status).toBe(200)
    const h = await house(10)
    await paid(h, 3)
    expect((await req('PATCH', `/api/core/performances/${h.performanceId}`, { capacity: 2 })).body.code).toBe('box-office.change.capacity-below-sold')
    expect((await req('PATCH', `/api/core/performances/${h.performanceId}`, { capacity: 3 })).status).toBe(200)
  })

  it('tells ticket holders when staging effects or a depicted warning are added, without naming a warning (C-57)', async () => {
    await rows("INSERT INTO core_settings (key, value, updated_at) VALUES ('core.site.origin', ?, 0) ON CONFLICT (key) DO UPDATE SET value = excluded.value", JSON.stringify('https://theatre.example'))
    const h = await house(10)
    const bought = await paid(h, 1)
    await rows("UPDATE core_productions SET state = 'published', published_at = 1 WHERE id = ?", h.productionId)
    const haze = (await inContext(() => listTerms('core.staging-effect'))).find(t => t.slug === 'haze')!.id
    const violence = (await inContext(() => listTerms('core.advisory'))).find(t => t.slug === 'violence')!.id
    expect((await req('PUT', `/api/core/productions/${h.productionId}/effects`, { effects: [{ termId: haze }] })).status).toBe(200)
    await deliver()
    expect(await told('box-office.guidance-added', bought)).toBe(1)
    // A mentioned warning is not told; a depicted one is, without its name.
    expect((await req('PUT', `/api/core/productions/${h.productionId}/advisories`, { advisories: [{ termId: violence, level: 'mentioned' }] })).status).toBe(200)
    await deliver()
    expect(await told('box-office.guidance-added', bought)).toBe(1)
    expect((await req('PUT', `/api/core/productions/${h.productionId}/advisories`, { advisories: [{ termId: violence, level: 'depicted' }] })).status).toBe(200)
    await deliver()
    expect(await told('box-office.guidance-added', bought)).toBe(2)
    const bodies = JSON.stringify(await rows('SELECT * FROM core_notifications WHERE type_key = ? AND subject_id = ?', 'box-office.guidance-added', bought))
    expect(bodies.toLowerCase()).not.toContain('violence')
  })

  it('tells every holder of a full house when guidance is added, each once', async () => {
    await rows("INSERT INTO core_settings (key, value, updated_at) VALUES ('core.site.origin', ?, 0) ON CONFLICT (key) DO UPDATE SET value = excluded.value", JSON.stringify('https://theatre.example'))
    const h = await house(40)
    const orders: string[] = []
    for (let i = 0; i < 30; i++) {
      resetRateLimits()
      orders.push(await reserved(h, 1))
    }
    await rows("UPDATE core_productions SET state = 'published', published_at = 1 WHERE id = ?", h.productionId)
    const haze = (await inContext(() => listTerms('core.staging-effect'))).find(t => t.slug === 'haze')!.id
    expect((await req('PUT', `/api/core/productions/${h.productionId}/effects`, { effects: [{ termId: haze }] })).status).toBe(200)
    await deliver()
    const counts = await rows<{ subject_id: string, n: number }>('SELECT subject_id, count(*) AS n FROM core_notifications WHERE type_key = ? AND subject_id IN (SELECT value FROM json_each(?)) GROUP BY subject_id', 'box-office.guidance-added', JSON.stringify(orders))
    expect(counts.map(c => c.subject_id).sort()).toEqual([...orders].sort())
    expect(counts.every(c => c.n === 1)).toBe(true)
  })
})
