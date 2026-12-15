// Payments' figures for Reports (REP-20): what was taken and what was refunded, by the way it was
// paid and the till it went through, on the operating day the money moved.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import takings from '../../server/contributions/core.measure/takings'
import refundsPaid from '../../server/contributions/core.measure/refunds-paid'
import methodAccount from '../../server/contributions/reports.key/method-account'
import till from '../../server/contributions/reports.key/till'
import { env, inContext, setModule } from '../../../../tests/integration/helpers'

const NOV_30 = Date.UTC(2026, 10, 30, 12)
const EARLY = Date.UTC(2026, 10, 30, 2) // not-policy: 02:00 London, still the night of 29 November
const reader = newId('ppa')
const cash = newId('ppa')
let bar = ''

async function account(id: string, label: string) {
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, created_at, updated_at) VALUES (?, 'manual', ?, '[\"desk\"]', 'live', 0, 0)").bind(id, label).run()
}
async function paid(how: { account: string, amount: number, at: number, session?: string, state?: string, currency?: string }): Promise<string> {
  const intent = newId('pay')
  const attempt = newId('pat')
  await env.DB.prepare(`INSERT INTO payments_intents (id, amount_minor, currency, channel, state, expires_at, session_id, created_at, updated_at)
    VALUES (?, ?, ?, 'desk', 'open', ?, ?, ?, ?)`).bind(intent, how.amount, how.currency ?? 'GBP', how.at + 600_000, how.session ?? null, how.at, how.at).run()
  await env.DB.prepare('INSERT INTO payments_intent_parts (id, intent_id, owner_module, owner_record, open, amount_minor, created_at) VALUES (?, ?, \'tickets\', ?, 1, ?, ?)')
    .bind(`part_${attempt}`, intent, newId('ord'), how.amount, how.at).run()
  await env.DB.prepare(`INSERT INTO payments_attempts (id, intent_id, provider_account_id, method, amount_minor, state, idempotency_key, started_at, updated_at)
    VALUES (?, ?, ?, 'cash', ?, 'started', ?, ?, ?)`).bind(attempt, intent, how.account, how.amount, `k:${attempt}`, how.at - 60_000, how.at).run()
  await env.DB.prepare('UPDATE payments_attempts SET state = ?, answered_at = ? WHERE id = ?').bind(how.state ?? 'succeeded', how.at, attempt).run()
  if ((how.state ?? 'succeeded') !== 'succeeded') return attempt
  await env.DB.prepare('UPDATE payments_intents SET state = \'succeeded\', settled_at = ? WHERE id = ?').bind(how.at, intent).run()
  await env.DB.prepare('UPDATE payments_intent_parts SET settled_at = ? WHERE id = ?').bind(how.at, `part_${attempt}`).run()
  return attempt
}
async function refunded(attempt: string, amount: number, at: number, done = true) {
  const id = newId('rfd')
  await env.DB.prepare(`INSERT INTO payments_refunds (id, attempt_id, part_id, amount_minor, state, idempotency_key, self_approve_limit_minor, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`).bind(id, attempt, `part_${attempt}`, amount, done ? 'approved' : 'requested', `k:${id}`, at, at).run()
  if (!done) return
  for (const state of ['sent', 'succeeded']) await env.DB.prepare('UPDATE payments_refunds SET state = ?, updated_at = ? WHERE id = ?').bind(state, at, id).run()
}
const read = (figure: typeof takings, query: Record<string, unknown>) => inContext(() => figure.read!({ from: '2026-11-29', to: '2026-11-30', by: [], ...query } as never))

beforeAll(async () => {
  setClock(NOV_30)
  for (const id of ['finance', 'payments']) await setModule(id, true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await unit.commit()
  })
  await account(reader, 'Card machine')
  await account(cash, 'Cash')
  bar = newId('till')
  await env.DB.prepare(`INSERT INTO payments_sessions (id, point_label, opened_by, opened_at, state, float_minor, currency, created_at, updated_at)
    VALUES (?, 'Bar', ?, ?, 'closed', 0, 'GBP', ?, ?)`).bind(bar, newId('acc'), EARLY, EARLY, EARLY).run()
  const card = await paid({ account: reader, amount: 1500, at: NOV_30 })
  await paid({ account: cash, amount: 800, at: EARLY, session: bar })
  await paid({ account: reader, amount: 999, at: NOV_30, state: 'failed' })
  await paid({ account: reader, amount: 400, at: NOV_30 - 5 * 86_400_000 })
  await refunded(card, 500, NOV_30)
  await refunded(card, 300, NOV_30, false)
})

describe('Payments\' figures for Reports (REP-20)', () => {
  it('declares takings and refunds paid as money anyone who may see the ledger can read', () => {
    expect(takings).toMatchObject({ label: 'payments.measures.takings', unit: 'money', combine: 'sum', ability: 'finance.ledger.view' })
    expect(refundsPaid).toMatchObject({ label: 'payments.measures.refunds-paid', unit: 'money', combine: 'sum', ability: 'finance.ledger.view' })
  })

  it('adds up payments that succeeded, by how they were paid, the till and the operating day', async () => {
    expect(await read(takings, {})).toEqual({ rows: [{ keys: {}, value: 2300, currency: 'GBP' }] })
    expect((await read(takings, { by: ['payments.method-account'] })).rows).toEqual(expect.arrayContaining([
      { keys: { 'payments.method-account': reader }, value: 1500, currency: 'GBP' },
      { keys: { 'payments.method-account': cash }, value: 800, currency: 'GBP' },
    ]))
    expect((await read(takings, { by: ['day', 'payments.till'] })).rows).toEqual(expect.arrayContaining([
      { keys: { 'day': '2026-11-29', 'payments.till': 'Bar' }, value: 800, currency: 'GBP' },
      { keys: { 'day': '2026-11-30', 'payments.till': 'none' }, value: 1500, currency: 'GBP' },
    ]))
    expect((await read(takings, { filter: { key: 'payments.method-account', values: [cash] } })).rows).toEqual([{ keys: {}, value: 800, currency: 'GBP' }])
    expect(await read(takings, { scope: { production: 'pro_x' } })).toBe('unsupported')
  })

  it('adds up refunds once they have gone back, by the way the money came', async () => {
    expect((await read(refundsPaid, { by: ['payments.method-account'] })).rows).toEqual([{ keys: { 'payments.method-account': reader }, value: 500, currency: 'GBP' }])
  })

  it('names the ways of paying and the tills as breakdowns', async () => {
    expect(await inContext(() => methodAccount.values())).toEqual(expect.arrayContaining([{ value: reader, label: 'Card machine' }, { value: cash, label: 'Cash' }]))
    expect(await inContext(() => till.values())).toEqual(expect.arrayContaining([{ value: 'Bar', label: 'Bar' }, { value: 'none', label: 'Online, with no till' }]))
  })
})
