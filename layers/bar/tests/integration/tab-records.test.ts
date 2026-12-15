// The Bar tabs screen and closing tabs properly (BAR-26; T-I33): the list and its "Owed" view, raising a
// floating tab's limit, writing a tab off with a reason by someone who did not open it, after which the
// outlet may close and no income is posted; the sweep clears names and keeps the rows; an open staff
// tab holds its holder's erasure, which then clears the name.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { ensureVocabularies } from '../../../core/server/vocabularies/service'
import { eraseAccount, erasureHolds } from '../../../core/server/identity/erasure'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import tabsPost from '../../server/api/bar/tabs/index.post'
import chargePost from '../../server/api/bar/tabs/[id]/charge.post'
import listGet from '../../server/api/bar/tabs/list.get'
import tabGet from '../../server/api/bar/tabs/[id]/index.get'
import writeOffPost from '../../server/api/bar/tabs/[id]/write-off.post'
import limitPost from '../../server/api/bar/tabs/[id]/limit.post'
import closePost from '../../server/api/bar/openings/[id]/close.post'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'
import { sweepTabNames } from '../../server/tab-records'
import { writtenOffTabs } from '../../server/takings'
import owed from '../../server/contributions/core.measure/tabs-owed'

const DAY = 86_400_000 // not-policy: a test's day
const NOW = Date.UTC(2026, 10, 30, 21) // not-policy: a test's moment
const handle = server({
  'POST /api/bar/tabs': tabsPost,
  'POST /api/bar/tabs/:id/charge': chargePost,
  'GET /api/bar/tabs/list': listGet,
  'GET /api/bar/tabs/:id': tabGet,
  'POST /api/bar/tabs/:id/write-off': writeOffPost,
  'POST /api/bar/tabs/:id/limit': limitPost,
  'POST /api/bar/openings/:id/close': closePost,
})
// The seller may also write tabs off, so it is the rule, not the ability, that stops them on their own tab.
const seller = person(['bar.sale.sell', 'bar.tab.open', 'bar.tab.write-off', 'bar.opening.manage'], { reassertedAt: NOW })
const manager = person(['bar.tab.write-off', 'bar.opening.manage'], { reassertedAt: NOW })
const viewer = person(['bar.tab.view'], { reassertedAt: NOW })

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function send(method: 'GET' | 'POST', path: string, body?: unknown, actor = manager) {
  const response = await call(handle, method, path, { actor, body, headers: method === 'POST' ? { 'idempotency-key': newId('req') } : {} })
  return { status: response.status, body: await response.json() as any }
}
const s = { outlet: '', crisps: '', tab: '', staff: '', holder: '', reason: '' }
const tab = async (id: string) => (await rows<{ state: string, holder_name: string | null, limit_minor: number | null, total_minor: number, opening_id: string | null }>('SELECT state, holder_name, limit_minor, total_minor, opening_id FROM bar_tabs WHERE id = ?', id))[0]!
const entries = async () => (await rows<{ n: number }>('SELECT count(*) AS n FROM finance_entries'))[0]!.n

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  await commit(async unit => standardListener({ payload: { moduleId: 'bar' } } as any, unit.view()))
  await commit(async (unit) => {
    const v = unit.view()
    const categoryId = addCategory(v, { name: 'Records snacks' })
    s.crisps = (await addProduct(v, { categoryId, name: 'Records crisps' }, { amountMinor: 150 }, seller.accountId!)).variantId
    s.outlet = addOutlet(v, { name: 'Records bar', kind: 'bar' })
  })
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await commit(unit => changeSetting(unit.view(), 'bar.tabs.enabled', true, { reason: 'test' }))
  await inContext(() => ensureVocabularies())
  s.reason = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.write-off-reason' AND slug = 'left-unpaid'"))[0]!.id

  s.tab = (await send('POST', '/api/bar/tabs', { outletId: s.outlet, name: 'Priya' }, seller)).body.id
  const charged = await send('POST', `/api/bar/tabs/${s.tab}/charge`, { outletId: s.outlet, clientKey: newId('key'), lines: [{ variantId: s.crisps, quantity: 2 }], expectedTotalMinor: 300 }, seller)
  expect(charged.status, JSON.stringify(charged.body)).toBe(200)
  // A staff tab, as "My bar tab" will open one: a holder with an account.
  s.holder = newId('acc')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, 'Sam Holder', 'staff', ?)").bind(s.holder, NOW).run()
  s.staff = newId('btab')
  await env.DB.prepare(`INSERT INTO bar_tabs (id, kind, realm, holder_name, holder_account, state, total_minor, currency, opened_by, opened_at, created_at, updated_at)
    VALUES (?, 'staff', 'members', 'Sam Holder', ?, 'open', 0, 'GBP', ?, ?, ?, ?)`).bind(s.staff, s.holder, s.holder, NOW - DAY, NOW - DAY, NOW - DAY).run()
})

describe('the Bar tabs screen (S17)', () => {
  it('lists every tab to someone who may see them, and only open staff tabs under "Owed"', async () => {
    expect((await send('GET', '/api/bar/tabs/list', undefined, person(['bar.sale.sell']))).status).toBe(403)
    const all = await send('GET', '/api/bar/tabs/list', undefined, viewer)
    expect(all.status, JSON.stringify(all.body)).toBe(200)
    expect(all.body.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: s.tab, name: 'Priya', kind: 'floating', outlet: 'Records bar', totalMinor: 300, sales: 1, state: 'open' }),
      expect.objectContaining({ id: s.staff, kind: 'staff', outlet: null }),
    ]))
    expect((await send('GET', '/api/bar/tabs/list?owed=yes', undefined, viewer)).body.rows.map((r: { id: string }) => r.id)).toEqual([s.staff])
    expect((await send('GET', '/api/bar/tabs/list?name=pri', undefined, viewer)).body.rows.map((r: { id: string }) => r.id)).toEqual([s.tab])
    expect((await send('GET', '/api/bar/tabs/list?kind=floating&from=2026-12-01', undefined, viewer)).body.rows).toEqual([])
  })

  it('gives Reports what open tabs owe, now, and nothing it cannot break down', async () => {
    const query = { from: '2026-11-01', to: '2026-11-30', by: [] }
    expect(await inContext(() => owed.read!(query))).toEqual({ rows: [{ keys: {}, currency: 'GBP', value: 300 }] })
    expect(await inContext(() => owed.read!({ ...query, by: ['performance'] }))).toBe('unsupported')
  })

  it('shows a tab with its sales, and tells the person who opened it why they cannot change it', async () => {
    const mine = await send('GET', `/api/bar/tabs/${s.tab}`, undefined, seller)
    expect(mine.body).toMatchObject({ tab: { name: 'Priya', totalMinor: 300, limitMinor: 5000 }, barred: 'opened', mayChange: false })
    expect(mine.body.sales).toHaveLength(1)
    expect((await send('GET', `/api/bar/tabs/${s.tab}`)).body).toMatchObject({ barred: null, mayChange: true })
  })
})

describe('raising a limit and writing off (BAR-26)', () => {
  it('raises a floating tab\'s limit only upwards, and never for the person who opened it', async () => {
    expect((await send('POST', `/api/bar/tabs/${s.tab}/limit`, { limitMinor: 8000 }, seller)).body.code).toBe('bar.tab.opened-it')
    expect((await send('POST', `/api/bar/tabs/${s.tab}/limit`, { limitMinor: 4000 })).body.code).toBe('bar.tab.limit-lower')
    expect((await send('POST', `/api/bar/tabs/${s.tab}/limit`, { limitMinor: 8000 })).status).toBe(200)
    expect(await tab(s.tab)).toMatchObject({ limit_minor: 8000 })
    expect((await send('POST', `/api/bar/tabs/${s.staff}/limit`, { limitMinor: 8000 })).body.code).toBe('bar.tab.staff-limit')
  })

  it('writes a tab off with a reason from the list, by someone else, posting nothing; then the outlet closes', async () => {
    const opening = (await tab(s.tab)).opening_id!
    expect((await send('POST', `/api/bar/openings/${opening}/close`, {})).body.code).toBe('bar.opening.tabs-open')
    expect((await send('POST', `/api/bar/tabs/${s.tab}/write-off`, { reasonTermId: s.reason, expectedTotalMinor: 300 }, seller)).body.code).toBe('bar.tab.opened-it')
    expect((await send('POST', `/api/bar/tabs/${s.tab}/write-off`, { reasonTermId: 'trm_nope', expectedTotalMinor: 300 })).body.code).toBe('bar.tab.reason-unknown')
    const retired = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.write-off-reason' AND slug = 'mistake'"))[0]!.id
    await env.DB.prepare('UPDATE core_terms SET retired_at = ? WHERE id = ?').bind(NOW, retired).run()
    expect((await send('POST', `/api/bar/tabs/${s.tab}/write-off`, { reasonTermId: retired, expectedTotalMinor: 300 })).body.code).toBe('bar.tab.reason-unknown')
    await env.DB.prepare('UPDATE core_terms SET retired_at = NULL WHERE id = ?').bind(retired).run()
    const stale = (await send('POST', `/api/bar/tabs/${s.tab}/write-off`, { reasonTermId: s.reason, expectedTotalMinor: 200 })).body
    expect([stale.code, stale.reason]).toEqual(['bar.tab.total-changed', 'The tab owes £3.00 now, not £2.00.'])

    const before = await entries()
    expect((await send('POST', `/api/bar/tabs/${s.tab}/write-off`, { reasonTermId: s.reason, expectedTotalMinor: 300 })).status).toBe(200)
    expect(await tab(s.tab)).toMatchObject({ state: 'written_off', total_minor: 300 })
    expect(await rows('SELECT state FROM bar_sales WHERE tab_id = ?', s.tab)).toEqual([{ state: 'awaiting_payment' }])
    expect(await entries()).toBe(before)
    expect((await send('GET', '/api/bar/tabs/list?state=written_off', undefined, viewer)).body.rows).toMatchObject([{ id: s.tab, totalMinor: 300 }])
    expect((await send('GET', `/api/bar/tabs/${s.tab}`)).body.tab).toMatchObject({ state: 'written_off', reason: 'Left without paying' })
    // The night report's line for the opening's performance (front-of-house.report-section/bar.ts).
    expect(await inContext(() => writtenOffTabs({ opening }))).toEqual([{ currency: 'GBP', tabs: 1, amountMinor: 300 }])
    expect((await send('POST', `/api/bar/openings/${opening}/close`, {})).status).toBe(200)
    // No event carries the name.
    expect(await rows("SELECT count(*) AS n FROM core_events WHERE payload LIKE '%Priya%'")).toEqual([{ n: 0 }])
  })
})

describe('names on tabs (T-I33)', () => {
  it('holds the erasure of someone whose staff tab is open, then clears the name and keeps the row', async () => {
    expect(await inContext(() => erasureHolds(s.holder))).toContain('bar.unpaid-tab')
    expect((await send('POST', `/api/bar/tabs/${s.staff}/write-off`, { reasonTermId: s.reason, expectedTotalMinor: 0 })).status).toBe(200)
    expect(await inContext(() => erasureHolds(s.holder))).not.toContain('bar.unpaid-tab')
    await inContext(() => eraseAccount(s.holder))
    expect(await tab(s.staff)).toMatchObject({ state: 'written_off', holder_name: null })
  })

  it('leaves names on closed tabs until the retention period has passed, then clears them', async () => {
    await commit(unit => sweepTabNames(unit.view()))
    expect(await tab(s.tab)).toMatchObject({ holder_name: 'Priya' })
    setClock(NOW + 401 * DAY)
    await commit(unit => sweepTabNames(unit.view()))
    expect(await tab(s.tab)).toMatchObject({ state: 'written_off', holder_name: null, total_minor: 300 })
    setClock(NOW)
  })
})
