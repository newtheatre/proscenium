// PAY-09: how a card was presented. A reader's provider reports contactless or chip and PIN with its
// answer; Payments keeps it on the attempt and tells each owner how its part was paid when it settles.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, nowMs, setClock } from '#kit'
import { addAttempt } from '../../server/answers'
import { attest, createIntent, recordAnswer } from '../../server/services'
import { answerOf } from '../../server/contributions/payments.provider/sumup'
import { seen } from '../../../../tests/fixtures/modules/snacks/server/contributions/payments.settlement/snacks'
import { env, inContext, rows, setModule } from '../../../../tests/integration/helpers'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const MINUTE = 60_000 // not-policy: a minute
const cash = newId('ppa')
const reader = newId('ppa')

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
