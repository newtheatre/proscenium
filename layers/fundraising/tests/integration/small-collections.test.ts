// The Small Donations Scheme switched on (FR-47, SD1) and collections for a fund counted and banked
// (FR-39, SD2, SD3): two different counters, notes over the limit kept out of the scheme, and banking
// makes the donations through Payments in the same unit.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import listGet from '../../server/api/fundraising/collections/index.get'
import listPost from '../../server/api/fundraising/collections/index.post'
import checkPost from '../../server/api/fundraising/collections/[id]/check.post'
import bankPost from '../../server/api/fundraising/collections/[id]/bank.post'
import handOverPost from '../../server/api/fundraising/collections/[id]/hand-over.post'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const bank = 'ppa_collectionbank'
const handle = server({
  'GET /api/fundraising/collections': listGet,
  'POST /api/fundraising/collections': listPost,
  'POST /api/fundraising/collections/:id/check': checkPost,
  'POST /api/fundraising/collections/:id/bank': bankPost,
  'POST /api/fundraising/collections/:id/hand-over': handOverPost,
})
const first = person(['fundraising.collection.record'])
const second = person(['fundraising.collection.record'])

async function req<T = any>(method: string, path: string, body?: unknown, actor = first): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}
const refusalOf = async (write: () => Promise<unknown>) => {
  try {
    await write()
    return null
  }
  catch (e) {
    return (e as { code?: string }).code
  }
}
const income = async (fundId: string) => (await rows<{ total: number }>(
  `SELECT coalesce(sum(e.amount_minor), 0) AS total FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id
    WHERE a.system_key = 'fundraising.donations' AND a.scope = ?`, fundId))[0]!.total

let fund = ''
const tin = (over: Record<string, unknown> = {}) => ({ fundId: fund, beneficiaryName: null, collectedOn: '2026-11-28', performanceId: null, totalMinor: 25000, overLimitMinor: 5000, ...over })
const banking = (over: Record<string, unknown> = {}) => ({ bankedOn: '2026-11-29', providerAccountId: bank, reference: 'TINS 28 NOV', ...over })

beforeAll(async () => {
  setClock(NOV_29)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'other', 'Bank transfer', '[\"desk\"]', 'live', 1, ?, ?)").bind(bank, NOV_29, NOV_29).run()
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
})

describe('FR-47: switching on the Small Donations Scheme', () => {
  it('is refused while Gift Aid is off, and collections for a fund wait for it', async () => {
    expect((await req('POST', '/api/fundraising/collections', tin())).body.code).toBe('fundraising.collection.off')
    expect(await inContext(() => refusalOf(() => commit(unit => changeSetting(unit, 'fundraising.small-donations.enabled', true, { confirm: true }))))).toBe('core.setting.rule-failed')
    await commit(async (unit) => {
      await changeSetting(unit, 'fundraising.gift-aid.charity-name', 'New Theatre Trust', { confirm: true })
      await changeSetting(unit, 'fundraising.gift-aid.hmrc-reference', 'AB12345', { confirm: true })
    })
    await commit(unit => changeSetting(unit, 'fundraising.gift-aid.enabled', true, { confirm: true }))
    await commit(unit => changeSetting(unit, 'fundraising.small-donations.enabled', true, { confirm: true }))
    expect(await rows("SELECT 1 FROM core_audit WHERE record_type = 'core.setting' AND record_id = 'fundraising.small-donations.enabled'")).toHaveLength(1)
    expect((await req('GET', '/api/fundraising/collections')).body).toMatchObject({ forFunds: true, forCharities: false })
  })
})

describe('FR-39: counting a collection and banking it', () => {
  it('refuses notes over the limit above the total, and a charity collection while those are off', async () => {
    expect((await req('POST', '/api/fundraising/collections', tin({ overLimitMinor: 30000 }))).body.code).toBe('fundraising.collection.over-limit')
    expect((await req('POST', '/api/fundraising/collections', tin({ fundId: null, beneficiaryName: 'Nightline' }))).body.code).toBe('fundraising.collection.off')
    expect((await req('POST', '/api/fundraising/collections', tin({ beneficiaryName: 'Nightline' }))).status).toBe(422)
  })

  it('is checked by a second counter, then banked as two donations through Payments', async () => {
    const id = (await req('POST', '/api/fundraising/collections', tin())).body.collectionId
    expect((await req('POST', `/api/fundraising/collections/${id}/bank`, banking())).body.code).toBe('fundraising.collection.not-held')
    expect((await req('POST', `/api/fundraising/collections/${id}/check`, { countedMinor: 25000 })).body.code).toBe('fundraising.collection.same-counter')
    expect((await req('POST', `/api/fundraising/collections/${id}/check`, { countedMinor: 25000 }, second)).status).toBe(200)
    expect((await req('POST', `/api/fundraising/collections/${id}/hand-over`, { handedOverOn: '2026-11-29' })).body.code).toBe('fundraising.collection.not-for-charity')
    expect((await req('POST', `/api/fundraising/collections/${id}/bank`, banking({ bankedOn: '2026-11-27' }))).body.code).toBe('fundraising.collection.bank-date')
    const banked = await req('POST', `/api/fundraising/collections/${id}/bank`, banking())
    expect(banked.status, JSON.stringify(banked.body)).toBe(200)
    const gifts = await rows<{ amount_minor: number, sds_status: string, channel: string, state: string, received_on: string, fund_id: string }>(
      'SELECT amount_minor, sds_status, channel, state, received_on, fund_id FROM fundraising_donations ORDER BY amount_minor DESC')
    expect(gifts).toEqual([
      { amount_minor: 20000, sds_status: 'eligible', channel: 'collection', state: 'received', received_on: '2026-11-28', fund_id: fund },
      { amount_minor: 5000, sds_status: 'excluded', channel: 'collection', state: 'received', received_on: '2026-11-28', fund_id: fund },
    ])
    expect(await income(fund)).toBe(-25000)
    const listed = (await req('GET', '/api/fundraising/collections')).body.collections.find((c: { id: string }) => c.id === id)
    expect(listed).toMatchObject({ state: 'banked', bankedOn: '2026-11-29', fundName: expect.any(String), overLimitMinor: 5000 })
    expect((await req('POST', `/api/fundraising/collections/${id}/bank`, banking())).body.code).toBe('fundraising.collection.not-held')
    expect(await rows("SELECT 1 FROM core_events WHERE name = 'fundraising.donation.received'")).toHaveLength(2)
  })

  it('banks a collection all within the limit as one donation', async () => {
    const id = (await req('POST', '/api/fundraising/collections', tin({ totalMinor: 4000, overLimitMinor: 0, collectedOn: '2026-11-29' }))).body.collectionId
    await req('POST', `/api/fundraising/collections/${id}/check`, { countedMinor: 4000 }, second)
    expect((await req('POST', `/api/fundraising/collections/${id}/bank`, banking({ reference: 'TIN 29 NOV' }))).status).toBe(200)
    expect(await rows("SELECT 1 FROM fundraising_donations WHERE received_on = '2026-11-29' AND sds_status = 'eligible' AND amount_minor = 4000")).toHaveLength(1)
    expect(await rows("SELECT 1 FROM fundraising_donations WHERE received_on = '2026-11-29' AND sds_status = 'excluded'")).toHaveLength(0)
  })
})
