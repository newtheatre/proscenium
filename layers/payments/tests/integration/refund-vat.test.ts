// A refund reverses the VAT its sale posted (cross-module ruling R2): each refund its share of the
// sale's own split, at the code and registration of the sale, the last taking what is left.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, nowMs, setClock } from '#kit'
import { collect, requestRefund, approveRefund, recordAnswer } from '../../server/services'
import { addAttempt } from '../../server/answers'
import { world } from '../../../../tests/fixtures/modules/cardco/server/contributions/payments.provider/cardco'
import { deliver, env, inContext, rows, setModule } from '../../../../tests/integration/helpers'

const NOV_16 = Date.UTC(2026, 10, 16, 12) // not-policy: a test's moment
const fixture = globalThis as { ticketsTaxCode?: string }
let card: string

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
const set = (key: string, value: unknown) => commit(unit => changeSetting(unit.view(), key, value, { reason: 'test', confirm: true }))

/** Tickets paid online, returning the intent and its one part. */
async function paid(amount: number): Promise<{ intentId: string, partId: string }> {
  const order = newId('tko')
  const { intentId, attemptId } = await commit(async (unit) => {
    const view = unit.view()
    view.add({ sql: "INSERT INTO tickets_orders (id, amount_minor, state) VALUES (?, ?, 'held')", params: [order, amount] })
    const { intentId } = await collect(view, { parts: [{ owner: { module: 'tickets', record: order }, amountMinor: amount }], expiresAt: nowMs() + 600_000 })
    return { intentId, attemptId: addAttempt(view, { intentId, providerAccountId: card, method: 'card_online', amountMinor: amount }).id }
  })
  await inContext(() => recordAnswer(attemptId, { state: 'succeeded', providerRef: `cc_${attemptId}` }, { kind: 'poll' }))
  const [part] = await rows<{ id: string }>('SELECT id FROM payments_intent_parts WHERE intent_id = ?', intentId)
  return { intentId, partId: part!.id }
}
async function refunded(partId: string, amountMinor: number): Promise<string> {
  const asked = await commit(unit => requestRefund(unit.view(), { partId, amountMinor, requestedBy: 'acc_asker' }))
  await commit(unit => approveRefund(unit.view(), asked.refundId, 'acc_approver'))
  await deliver()
  return asked.refundId
}
/** Each account's movement over the sale and its refunds. */
async function movement(intentId: string, refundIds: string[]): Promise<Record<string, number>> {
  const keys = [`payments:intent:${intentId}:paid`, ...refundIds.map(id => `payments:refund:${id}`)]
  const found = await rows<{ system_key: string, n: number }>(
    `SELECT a.system_key, sum(e.amount_minor) AS n FROM finance_entries e JOIN finance_postings p ON p.id = e.posting_id JOIN finance_accounts a ON a.id = e.account_id
      WHERE p.idempotency_key IN (SELECT value FROM json_each(?)) GROUP BY a.system_key`, JSON.stringify(keys))
  return Object.fromEntries(found.map(r => [r.system_key, r.n]))
}

beforeAll(async () => {
  setClock(NOV_16)
  for (const id of ['finance', 'payments', 'tickets', 'cardco']) await setModule(id, true)
  await set('core.locale.time-zone', 'Europe/London')
  card = newId('ppa')
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cardco', 'CardCo', '[\"online\"]', 'live', 1, ?, ?)").bind(card, NOV_16, NOV_16).run()
  await set('finance.tax.number', 'GB123456789')
  world.refundAnswer = { state: 'succeeded', providerRef: 're_vat' }
  fixture.ticketsTaxCode = 'standard'
})
afterAll(() => {
  delete fixture.ticketsTaxCode
})

describe('a refund reverses its sale\'s VAT (ruling R2)', () => {
  it('reverses nothing for a sale made before the theatre registered for VAT', async () => {
    const sale = await paid(1200)
    await set('finance.tax.registered', true)
    const refund = await refunded(sale.partId, 1200)
    expect(await movement(sale.intentId, [refund])).toEqual({ 'payments.card-clearing': 0, 'tickets.income': 0 })
  })

  it('reverses to the penny over several refunds, the last taking what is left', async () => {
    const sale = await paid(2400)
    expect((await movement(sale.intentId, []))['finance.vat-output']).toBe(-400)
    const refunds = [await refunded(sale.partId, 800), await refunded(sale.partId, 800), await refunded(sale.partId, 800)]
    expect(await movement(sale.intentId, refunds)).toEqual({ 'payments.card-clearing': 0, 'tickets.income': 0, 'finance.vat-output': 0 })
  })

  it('reverses the VAT a sale charged after the theatre deregistered', async () => {
    const sale = await paid(1200)
    await set('finance.tax.registered', false)
    const refund = await refunded(sale.partId, 1200)
    expect(await movement(sale.intentId, [refund])).toEqual({ 'payments.card-clearing': 0, 'tickets.income': 0, 'finance.vat-output': 0 })
  })
})
