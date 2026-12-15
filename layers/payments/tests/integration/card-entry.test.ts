// PAY-09: how a card was presented. A reader's provider reports contactless or chip and PIN with its
// answer, and a seller ticks it for a payment they vouch for; each owner is told when its part settles.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, nowMs, setClock } from '#kit'
import { addAttempt } from '../../server/answers'
import { attest, createIntent, recordAnswer, startAttempt } from '../../server/services'
import { answerOf } from '../../server/contributions/payments.provider/sumup'
import attestRoute from '../../server/api/payments/intents/[id]/attest.post'
import startRoute from '../../server/api/payments/intents/[id]/start.post'
import returnRoute from '../../server/api/payments/handoff/[attempt]/[proof].get'
import tillMethodsRoute from '../../server/api/payments/till/methods.get'
import { seen } from '../../../../tests/fixtures/modules/snacks/server/contributions/payments.settlement/snacks'
import { call, env, inContext, person, rows, saveKey, server, setModule } from '../../../../tests/integration/helpers'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const MINUTE = 60_000 // not-policy: a minute
const cash = newId('ppa')
const reader = newId('ppa')
const machine = newId('ppa')
const app = newId('ppa')
const sumup = newId('ppa')
const handle = server({
  'POST /api/payments/intents/:id/attest': attestRoute,
  'POST /api/payments/intents/:id/start': startRoute,
  'GET /api/payments/handoff/:attempt/:proof': returnRoute,
  'GET /api/payments/till/methods': tillMethodsRoute,
})
const seller = person(['payments.attempt.attest'])

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}

async function sale(amount: number): Promise<string> {
  const saleId = newId('sns')
  return commit(async (unit) => {
    const view = unit.view()
    view.add({ sql: "INSERT INTO snacks_sales (id, amount_minor, state) VALUES (?, ?, 'held')", params: [saleId, amount] })
    return (await createIntent(view, { parts: [{ owner: { module: 'snacks', record: saleId }, amountMinor: amount }], channel: 'desk', expiresAt: nowMs() + 15 * MINUTE })).intentId
  })
}

async function byReader(intentId: string, amount: number, cardEntry?: 'contactless' | 'chip' | 'other'): Promise<string> {
  const attemptId = await commit(async unit => addAttempt(unit.view(), { intentId, providerAccountId: reader, method: 'card_reader', amountMinor: amount }).id)
  await inContext(() => recordAnswer(attemptId, { state: 'succeeded', ...(cardEntry ? { cardEntry } : {}) }, { kind: 'poll' }))
  return attemptId
}

beforeAll(async () => {
  setClock(NOV_29)
  for (const id of ['finance', 'payments', 'tickets', 'snacks']) await setModule(id, true)
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cash', 'Cash', '[\"desk\"]', 'live', 1, ?, ?)").bind(cash, NOV_29, NOV_29).run()
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cardco', 'CardCo', '[\"desk\"]', 'live', 1, ?, ?)").bind(reader, NOV_29, NOV_29).run()
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'attested-card', 'Card machine', '[\"desk\"]', 'live', 1, ?, ?)").bind(machine, NOV_29, NOV_29).run()
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'sumup-handoff', 'SumUp app', '[\"desk\"]', 'live', 1, ?, ?)").bind(app, NOV_29, NOV_29).run()
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'sumup', 'SumUp', '[\"desk\"]', 'live', 1, ?, ?)").bind(sumup, NOV_29, NOV_29).run()
  await saveKey('PAYMENTS_SUMUP_AFFILIATE_KEY', 'sup_afk_test')
  await saveKey('PAYMENTS_SUMUP_APP_ID', 'com.example.theatre')
})

afterAll(async () => {
  await saveKey('PAYMENTS_SUMUP_AFFILIATE_KEY', null)
  await saveKey('PAYMENTS_SUMUP_APP_ID', null)
})

beforeEach(() => {
  seen.length = 0
})

describe('PAY-09: how a card was presented', () => {
  it('keeps what the reader reported on the attempt, and tells the owner the part was paid contactless', async () => {
    const intentId = await sale(500)
    const attemptId = await byReader(intentId, 500, 'contactless')
    expect(await rows('SELECT card_entry FROM payments_attempts WHERE id = ?', attemptId)).toEqual([{ card_entry: 'contactless' }])
    expect(seen.map(p => p.paidWith)).toEqual(['contactless'])
  })

  it('says chip and PIN, card when the reader did not say, and cash for cash', async () => {
    await byReader(await sale(500), 500, 'chip')
    await byReader(await sale(500), 500)
    await inContext(async () => attest({ intentId: await sale(500), providerAccountId: cash, method: 'cash' }))
    expect(seen.map(p => p.paidWith)).toEqual(['chip-and-pin', 'card', 'cash'])
  })

  it('says mixed when the payment was taken in more than one way', async () => {
    const intentId = await sale(1000)
    await inContext(() => attest({ intentId, providerAccountId: cash, method: 'cash', amountMinor: 400 }))
    await byReader(intentId, 600, 'contactless')
    expect(seen.map(p => p.paidWith)).toEqual(['mixed'])
  })

  it('reads SumUp\'s entry mode: a phone or watch at the reader is contactless', () => {
    const attempt = { providerRef: null, currency: 'GBP' } as never
    const entry = (mode: string) => (answerOf({ id: 't', status: 'SUCCESSFUL', amount: 5, currency: 'GBP', entry_mode: mode }, attempt) as { cardEntry?: string }).cardEntry
    expect(['contactless', 'contactless magstripe', 'apple pay', 'google pay', 'chip', 'magstripe', 'customer entry'].map(entry))
      .toEqual(['contactless', 'contactless', 'contactless', 'contactless', 'chip', 'other', 'other'])
    expect((answerOf({ id: 't', status: 'SUCCESSFUL', amount: 5, currency: 'GBP' }, attempt) as { cardEntry?: string }).cardEntry).toBeUndefined()
  })
})

describe('PAY-09: a seller says a payment they vouch for was contactless', () => {
  const post = (path: string, body: object) => call(handle, 'POST', path, { actor: seller, body, headers: { 'idempotency-key': newId('key') } })

  it('offers the tick on the card machine and the SumUp app, and on no other way', async () => {
    const listed = await (await call(handle, 'GET', '/api/payments/till/methods', { actor: seller })).json() as { methods: { providerAccountId: string, askContactless: boolean }[] }
    const asks = Object.fromEntries(listed.methods.map(m => [m.providerAccountId, m.askContactless]))
    expect(asks).toEqual({ [cash]: false, [machine]: true, [app]: true })
  })

  it('counts a ticked card machine payment as contactless, in the seller\'s name', async () => {
    const intentId = await sale(500)
    const res = await post(`/api/payments/intents/${intentId}/attest`, { providerAccountId: machine, method: 'card_attested', contactless: true })
    expect(res.status).toBe(200)
    const { attemptId } = await res.json() as { attemptId: string }
    expect(await rows('SELECT card_entry FROM payments_attempts WHERE id = ?', attemptId)).toEqual([{ card_entry: 'contactless' }])
    expect(seen.map(p => p.paidWith)).toEqual(['contactless'])
    const audit = await rows<{ actor_account_id: string, detail: string }>("SELECT actor_account_id, detail FROM core_audit WHERE record_type = 'payments.attempt' AND record_id = ? AND action = 'create'", attemptId)
    expect(audit.map(a => ({ by: a.actor_account_id, cardEntry: JSON.parse(a.detail).cardEntry }))).toEqual([{ by: (seller as { accountId: string }).accountId, cardEntry: 'contactless' }])
  })

  it('never assumes it: an unticked card machine payment is a card', async () => {
    const intentId = await sale(500)
    const { attemptId } = await (await post(`/api/payments/intents/${intentId}/attest`, { providerAccountId: machine, method: 'card_attested' })).json() as { attemptId: string }
    expect(await rows('SELECT card_entry FROM payments_attempts WHERE id = ?', attemptId)).toEqual([{ card_entry: null }])
    expect(seen.map(p => p.paidWith)).toEqual(['card'])
  })

  it('refuses the tick for cash and for a reader that reports for itself', async () => {
    const res = await post(`/api/payments/intents/${await sale(500)}/attest`, { providerAccountId: cash, method: 'cash', contactless: true })
    expect(res.status).toBe(422)
    expect((await res.json() as { code: string }).code).toBe('payments.attempt.contactless-not-asked')
    await expect(inContext(async () => startAttempt(await sale(500), { providerAccountId: sumup, method: 'card_reader', contactless: true })))
      .rejects.toMatchObject({ code: 'payments.attempt.contactless-not-asked' })
    expect(seen).toEqual([])
  })

  it('keeps a tick given before handing off to the SumUp app, and counts the app\'s success as contactless', async () => {
    const intentId = await sale(800)
    const started = await (await post(`/api/payments/intents/${intentId}/start`, { providerAccountId: app, method: 'card_reader', contactless: true })).json() as { attemptId: string, next: { url: string } }
    const back = new URL(new URL(started.next.url).searchParams.get('callback')!)
    expect((await call(handle, 'GET', `${back.pathname}?${new URLSearchParams({ 'smp-status': 'success', 'smp-tx-code': 'TX1', 'foreign-tx-id': started.attemptId })}`)).status).toBe(302)
    expect(await rows('SELECT state, card_entry FROM payments_attempts WHERE id = ?', started.attemptId)).toEqual([{ state: 'succeeded', card_entry: 'contactless' }])
    expect(seen.map(p => p.paidWith)).toEqual(['contactless'])
  })

  it('says card for an unticked SumUp app payment', async () => {
    const intentId = await sale(800)
    const started = await (await post(`/api/payments/intents/${intentId}/start`, { providerAccountId: app, method: 'card_reader' })).json() as { attemptId: string, next: { url: string } }
    const back = new URL(new URL(started.next.url).searchParams.get('callback')!)
    await call(handle, 'GET', `${back.pathname}?${new URLSearchParams({ 'smp-status': 'success', 'foreign-tx-id': started.attemptId })}`)
    expect(seen.map(p => p.paidWith)).toEqual(['card'])
  })
})
