// Money still held for a cancelled performance (ruling of 2 December 2026 on the after-sale review, L2):
// the period close lists it; a performance manager refunds everyone still booked, and only someone who
// may close a finance period keeps it as ticket income.
import { beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId, nowMs, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { addAttempt } from '../../../payments/server/answers'
import { recordAnswer } from '../../../payments/server/services'
import { world } from '../../../../tests/fixtures/modules/cardco/server/contributions/payments.provider/cardco'
import { call, deliver, env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import heldGet from '../../server/api/box-office/performances/[id]/held/index.get'
import heldPost from '../../server/api/box-office/performances/[id]/held/index.post'
import closeCheck from '../../server/contributions/finance.period-close-check/unrecognised-income'
import { buy, house, manager, NOV_16, ready, req, type House } from './stage'

const handle = server({
  'GET /api/box-office/performances/:id/held': heldGet,
  'POST /api/box-office/performances/:id/held': heldPost,
})
const treasurer = person(['finance.period.close', 'box-office.performance.manage'])
let card: string
let guests = 0

async function paidBooking(h: House): Promise<string> {
  const made = await buy(h, 2)
  if (!made.ok) throw new Error(made.code)
  const b = made.basket
  const started = await req('POST', `/api/box-office/baskets/${b.orderId}/checkout`, { expectedTotalMinor: b.totalMinor, email: `held${++guests}@example.org`, name: 'Held Guest' }, null, { 'x-basket-token': b.token })
  const attemptId = await inContext(async () => {
    const unit = createUnit()
    const attempt = addAttempt(unit.view(), { intentId: started.body.intentId, providerAccountId: card, method: 'card_online', amountMinor: b.totalMinor })
    await unit.commit()
    return attempt.id
  })
  expect(await inContext(() => recordAnswer(attemptId, { state: 'succeeded', providerRef: `cc_${attemptId}` }, { kind: 'poll' }))).toMatchObject({ settled: true })
  return b.orderId
}

// Cancelled with its paid booking kept, as an exchange offered on a cancellation leaves it.
const cancelKeepingBookings = (h: House) => rows("UPDATE core_performances SET state = 'cancelled', cancelled_at = ?, cancel_reason_term_id = (SELECT id FROM core_terms WHERE vocabulary_key = 'core.cancel-reason' LIMIT 1) WHERE id = ?", nowMs(), h.performanceId)
const ledger = async (h: House, key: string) => (await rows<{ total: number }>('SELECT coalesce(sum(e.amount_minor), 0) AS total FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE a.system_key = ? AND e.performance_id = ?', key, h.performanceId))[0]!.total
const period = () => ({ id: 'fpe_test', startsOn: '2026-11-01', endsOn: '2026-11-30', startsAt: Date.UTC(2026, 10, 1), endsAt: Date.UTC(2026, 11, 1) })
const warned = async (h: House) => (await inContext(() => closeCheck.warnings!(period()))).filter(w => w.to === `/console/box-office/performances/${h.performanceId}`)
const act = (h: House, action: 'keep' | 'refund', expectedMinor: number, actor = action === 'keep' ? treasurer : manager) => call(handle, 'POST', `/api/box-office/performances/${h.performanceId}/held`, { actor, body: { action, expectedMinor }, headers: { 'idempotency-key': newId('idem') } })

beforeAll(async () => {
  setClock(NOV_16)
  resetRateLimits()
  await ready()
  await setModule('cardco', true)
  card = newId('ppa')
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cardco', 'CardCo', '[\"online\"]', 'live', 1, ?, ?)").bind(card, NOV_16, NOV_16).run()
  world.refundAnswer = { state: 'succeeded', providerRef: 're_held' }
})

describe('money held for a cancelled performance', () => {
  it('is listed at the period close, and kept as ticket income when staff say so', async () => {
    const h = await house(10)
    const orderId = await paidBooking(h)
    expect(await warned(h)).toEqual([])
    await cancelKeepingBookings(h)
    const [warning] = await warned(h)
    expect(warning!.sentence).toContain('£24.00')

    const held = await call(handle, 'GET', `/api/box-office/performances/${h.performanceId}/held`, { actor: manager })
    expect(held.status).toBe(200)
    expect(await held.json()).toMatchObject({ heldMinor: 2400, currency: 'GBP', bookings: 1, cancelled: true, mayKeep: false })
    expect(await (await call(handle, 'GET', `/api/box-office/performances/${h.performanceId}/held`, { actor: treasurer })).json()).toMatchObject({ mayKeep: true })

    // Keeping buyers' money for a show that never happened is a finance decision, not the box office's.
    const notFinance = await act(h, 'keep', 2400, manager)
    expect(notFinance.status).toBe(403)
    expect(await ledger(h, 'box-office.deferred-ticket-income')).toBe(-2400)
    // Nor finance's alone: whoever keeps it must see the bookings too (ruling 5).
    const financeOnly = await act(h, 'keep', 2400, person(['finance.period.close']))
    expect(financeOnly.status).toBe(403)
    expect(await ledger(h, 'box-office.deferred-ticket-income')).toBe(-2400)

    const stale = await act(h, 'keep', 1200)
    expect(stale.status).toBe(409)
    expect(await stale.json()).toMatchObject({ code: 'box-office.held.changed' })
    expect((await act(h, 'keep', 2400)).status).toBe(200)
    const [audit] = await rows<{ actor_account_id: string, detail: string }>("SELECT actor_account_id, detail FROM core_audit WHERE record_type = 'core.performance' AND record_id = ? AND json_extract(detail, '$.heldKept') IS NOT NULL", h.performanceId)
    expect(audit).toMatchObject({ actor_account_id: treasurer.accountId })
    expect(JSON.parse(audit!.detail)).toEqual({ heldKept: 2400 })
    expect(await ledger(h, 'box-office.deferred-ticket-income')).toBe(0)
    expect(await ledger(h, 'box-office.ticket-income')).toBe(-2400)
    expect(await warned(h)).toEqual([])
    // The bookings stay as they are; a refund asked for later comes out of ticket income.
    expect((await rows<{ state: string }>('SELECT state FROM box_office_orders WHERE id = ?', orderId))[0]!.state).toBe('confirmed')
  })

  it('is refunded to everyone still booked when staff say so', async () => {
    const h = await house(10)
    const orderId = await paidBooking(h)
    await cancelKeepingBookings(h)
    expect((await act(h, 'refund', 2400)).status).toBe(200)
    expect(JSON.parse((await rows<{ detail: string }>("SELECT detail FROM core_audit WHERE record_type = 'core.performance' AND record_id = ? AND json_extract(detail, '$.heldRefunded') IS NOT NULL", h.performanceId))[0]!.detail)).toEqual({ heldRefunded: 2400, bookings: 1 })
    await deliver()
    expect((await rows<{ state: string }>('SELECT state FROM box_office_orders WHERE id = ?', orderId))[0]!.state).toBe('cancelled')
    const [refund] = await rows<{ amount_minor: number, state: string }>('SELECT r.amount_minor, r.state FROM payments_refunds r JOIN payments_intent_parts p ON p.id = r.part_id WHERE p.owner_record = ?', orderId)
    expect(refund).toMatchObject({ amount_minor: 2400, state: 'succeeded' })
    expect(await ledger(h, 'box-office.deferred-ticket-income')).toBe(0)
    expect(await warned(h)).toEqual([])
  })

  it('is neither kept nor refunded while the performance is still going ahead', async () => {
    const h = await house(10)
    await paidBooking(h)
    const refused = await act(h, 'keep', 2400)
    expect(refused.status).toBe(409)
    expect(await refused.json()).toMatchObject({ code: 'box-office.held.not-cancelled' })
    expect((await act(h, 'refund', 2400)).status).toBe(409)
  })
})
