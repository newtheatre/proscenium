// Floating bar tabs (BAR-24; T-D10, T-I32 in part): a tab opens under a name at an outlet, the till's
// basket is charged to it with the age check, the limit and stock as for a paid sale, nothing is posted
// to the ledger, and the outlet cannot close while a floating tab is open.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import tabsGet from '../../server/api/bar/tabs/index.get'
import tabsPost from '../../server/api/bar/tabs/index.post'
import chargePost from '../../server/api/bar/tabs/[id]/charge.post'
import closeTabPost from '../../server/api/bar/tabs/[id]/close.post'
import closePost from '../../server/api/bar/openings/[id]/close.post'
import salesGet from '../../server/api/bar/sales/index.get'
import itemPost from '../../server/api/bar/stock/items/index.post'
import locationPost from '../../server/api/bar/stock/locations/index.post'
import recipePost from '../../server/api/bar/variants/[id]/recipe.post'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'

const NOW = Date.UTC(2026, 10, 30, 19) // not-policy: a test's moment
const handle = server({
  'GET /api/bar/tabs': tabsGet,
  'POST /api/bar/tabs': tabsPost,
  'POST /api/bar/tabs/:id/charge': chargePost,
  'POST /api/bar/tabs/:id/close': closeTabPost,
  'POST /api/bar/openings/:id/close': closePost,
  'GET /api/bar/sales': salesGet,
  'POST /api/bar/stock/items': itemPost,
  'POST /api/bar/stock/locations': locationPost,
  'POST /api/bar/variants/:id/recipe': recipePost,
})
const seller = person(['bar.sale.sell', 'bar.tab.open', 'bar.opening.manage', 'bar.sale.view'], { reassertedAt: NOW })
// May sell, but not open or charge tabs.
const plain = person(['bar.sale.sell'], { reassertedAt: NOW })
const manager = person(['bar.stock.manage', 'bar.product.manage'], { reassertedAt: NOW })

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function send(method: 'GET' | 'POST', path: string, body?: unknown, actor = seller) {
  const response = await call(handle, method, path, { actor, body, headers: method === 'POST' ? { 'idempotency-key': newId('req') } : {} })
  return { status: response.status, body: await response.json() as any }
}
const s = { outlet: '', other: '', pint: '', crisps: '', location: '', keg: '' }
const basket = (lines: [string, number][], expectedTotalMinor: number, extra: Record<string, unknown> = {}) =>
  ({ outletId: s.outlet, clientKey: newId('key'), lines: lines.map(([variantId, quantity]) => ({ variantId, quantity })), expectedTotalMinor, ...extra })
const open = (name: string, outletId = s.outlet, actor = seller) => send('POST', '/api/bar/tabs', { outletId, name }, actor)
const charge = (tabId: string, body: unknown, actor = seller) => send('POST', `/api/bar/tabs/${tabId}/charge`, body, actor)
const tab = async (id: string) => (await rows<{ state: string, total_minor: number, limit_minor: number | null, opening_id: string }>('SELECT state, total_minor, limit_minor, opening_id FROM bar_tabs WHERE id = ?', id))[0]!
const kegLevel = async () => (await rows<{ quantity: number }>('SELECT quantity FROM bar_stock_levels WHERE stock_item_id = ? AND location_id = ?', s.keg, s.location))[0]?.quantity ?? 0

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  await commit(async (unit) => {
    await standardListener({ payload: { moduleId: 'finance' } } as any, unit.view())
    await standardListener({ payload: { moduleId: 'bar' } } as any, unit.view())
  })
  s.location = (await send('POST', '/api/bar/stock/locations', { name: 'Tabs bar' }, manager)).body.locationId
  s.keg = (await send('POST', '/api/bar/stock/items', { name: 'Tabs lager keg', baseUnit: 'ml', packSize: 50000, packName: 'keg', countUnitSize: 50000 }, manager)).body.stockItemId
  await commit(async (unit) => {
    const v = unit.view()
    const categoryId = addCategory(v, { name: 'Tabs drinks' })
    s.pint = (await addProduct(v, { categoryId, name: 'Tabs lager', ageRestricted: true }, { name: 'Pint', amountMinor: 450 }, seller.accountId!)).variantId
    s.crisps = (await addProduct(v, { categoryId, name: 'Tabs crisps' }, { amountMinor: 120 }, seller.accountId!)).variantId
    s.outlet = addOutlet(v, { name: 'Tabs bar', kind: 'bar', stockLocationId: s.location })
    s.other = addOutlet(v, { name: 'Tabs kiosk', kind: 'kiosk' })
  })
  expect((await send('POST', `/api/bar/variants/${s.pint}/recipe`, { lines: [{ stockItemId: s.keg, quantity: 568 }] }, manager)).status).toBe(200)
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
})

describe('floating bar tabs', () => {
  it('are offered only once switched on, and only to someone who may open them', async () => {
    expect((await send('GET', `/api/bar/tabs?outlet=${s.outlet}`)).body).toEqual({ enabled: false, settleOnly: false, mayOpen: false, mayPick: false, tabs: [] })
    expect((await open('Priya')).body.code).toBe('bar.tabs.off')
    await commit(unit => changeSetting(unit.view(), 'bar.tabs.enabled', true, { reason: 'test' }))
    expect((await send('GET', `/api/bar/tabs?outlet=${s.outlet}`, undefined, plain)).body).toEqual({ enabled: true, settleOnly: false, mayOpen: false, mayPick: false, tabs: [] })
    expect((await open('Priya', s.outlet, plain)).status).toBe(403)
  })

  it('open under a name at an outlet, which starts trading, with the limit copied; one live tab per name', async () => {
    const made = await open('Priya')
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(await tab(made.body.id)).toMatchObject({ state: 'open', total_minor: 0, limit_minor: 5000 })
    expect(await rows("SELECT count(*) AS n FROM bar_openings WHERE outlet_id = ? AND state = 'open'", s.outlet)).toEqual([{ n: 1 }])
    expect((await open('  priya ')).body.code).toBe('bar.tab.name-taken')
    expect((await open('Priya', s.other)).status).toBe(200)
    const listed = (await send('GET', `/api/bar/tabs?outlet=${s.outlet}`)).body
    expect(listed).toMatchObject({ enabled: true, mayOpen: true, tabs: [{ id: made.body.id, kind: 'floating', name: 'Priya', state: 'open', totalMinor: 0, limitMinor: 5000, sales: 0 }] })
  })

  it('take the till\'s basket: the age check applies, stock moves at once and nothing is posted', async () => {
    const id = (await send('GET', `/api/bar/tabs?outlet=${s.outlet}`)).body.tabs[0].id as string
    const entries = async () => (await rows<{ n: number }>('SELECT count(*) AS n FROM finance_entries'))[0]!.n
    const before = await entries()
    expect((await charge(id, basket([[s.pint, 2]], 900))).body.code).toBe('bar.age-check.unanswered')
    expect((await charge(id, basket([[s.pint, 2]], 900, { ageCheck: 'id_checked' }), plain)).status).toBe(403)
    const charged = await charge(id, basket([[s.pint, 2], [s.crisps, 1]], 1020, { ageCheck: 'id_checked' }))
    expect(charged.status, JSON.stringify(charged.body)).toBe(200)
    expect(charged.body.totalMinor).toBe(1020)
    expect(await tab(id)).toMatchObject({ state: 'open', total_minor: 1020 })
    expect(await rows('SELECT state, tab_id, intent_id, channel FROM bar_sales WHERE id = ?', charged.body.saleId)).toEqual([{ state: 'awaiting_payment', tab_id: id, intent_id: null, channel: 'till' }])
    expect(await kegLevel()).toBe(-1136)
    expect(await rows('SELECT outcome FROM bar_age_checks WHERE sale_id = ?', charged.body.saleId)).toEqual([{ outcome: 'id_checked' }])
    expect(await entries()).toBe(before)
    const listed = (await send('GET', '/api/bar/sales?state=on_tab')).body
    expect(listed.rows).toEqual(expect.arrayContaining([expect.objectContaining({ state: 'on_tab', totalMinor: 1020 })]))
  })

  it('refuse a charge past the limit with both figures, and a tab of another outlet', async () => {
    const id = (await send('GET', `/api/bar/tabs?outlet=${s.outlet}`)).body.tabs[0].id as string
    const over = await charge(id, basket([[s.crisps, 34]], 4080))
    expect(over.body).toMatchObject({ code: 'bar.tab.over-limit' })
    expect(over.body.reason).toBe('This would take the tab to £51.00. Its limit is £50.00.')
    expect(await tab(id)).toMatchObject({ total_minor: 1020 })
    const elsewhere = (await rows<{ id: string }>('SELECT id FROM bar_tabs WHERE outlet_id = ?', s.other))[0]!.id
    expect((await charge(elsewhere, basket([[s.crisps, 1]], 120))).body.code).toBe('bar.tab.other-outlet')
  })

  it('keep the outlet open until every floating tab is settled or written off', async () => {
    const id = (await send('GET', `/api/bar/tabs?outlet=${s.outlet}`)).body.tabs[0].id as string
    const refused = await send('POST', `/api/bar/openings/${(await tab(id)).opening_id}/close`, {})
    expect(refused.body.code).toBe('bar.opening.tabs-open')
  })
})

describe('bar tab guards (T-D10)', () => {
  const insertTab = (kind: 'staff' | 'floating', holder: string | null, name: string, opening: string | null, outlet: string | null) =>
    env.DB.prepare(`INSERT INTO bar_tabs (id, kind, realm, outlet_id, opening_id, holder_name, holder_account, state, total_minor, currency, opened_by, opened_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'open', 0, 'GBP', ?, ?, ?, ?)`).bind(newId('btab'), kind, kind === 'staff' ? 'members' : 'audience', outlet, opening, name, holder, seller.accountId, NOW, NOW, NOW).run()

  it('allow one live staff tab per account and one live floating tab per name at an outlet', async () => {
    const holder = newId('acc')
    await insertTab('staff', holder, 'Sam', null, null)
    await expect(insertTab('staff', holder, 'Sam', null, null)).rejects.toThrow(/UNIQUE/)
    const opening = (await rows<{ id: string }>("SELECT id FROM bar_openings WHERE outlet_id = ? AND state = 'open'", s.outlet))[0]!.id
    await expect(insertTab('floating', null, 'PRIYA', opening, s.outlet)).rejects.toThrow(/UNIQUE/)
  })

  it('keep the total to the trigger and a final tab final, and refuse a charge to a tab that is not open', async () => {
    const id = (await rows<{ id: string }>("SELECT id FROM bar_tabs WHERE outlet_id = ? AND holder_name = 'Priya'", s.outlet))[0]!.id
    await expect(env.DB.prepare('UPDATE bar_tabs SET total_minor = 1 WHERE id = ?').bind(id).run()).rejects.toThrow(/sum of what is charged/)
    await expect(env.DB.prepare("UPDATE bar_tabs SET state = 'settled' WHERE id = ?").bind(id).run()).rejects.toThrow(/life cycle/)
    await env.DB.prepare("UPDATE bar_tabs SET state = 'settling' WHERE id = ?").bind(id).run()
    expect((await charge(id, basket([[s.crisps, 1]], 120))).body.code).toBe('bar.tab.not-open')
    await env.DB.prepare("UPDATE bar_tabs SET state = 'settled' WHERE id = ?").bind(id).run()
    await expect(env.DB.prepare("UPDATE bar_tabs SET state = 'open' WHERE id = ?").bind(id).run()).rejects.toThrow(/life cycle/)
    await expect(env.DB.prepare('UPDATE bar_tabs SET limit_minor = 9000 WHERE id = ?').bind(id).run()).rejects.toThrow(/life cycle/)
    await env.DB.prepare('UPDATE bar_tabs SET holder_name = NULL WHERE id = ?').bind(id).run()
    // A sale's tab is set once, and a sale on a tab never takes a payment of its own.
    const onTab = (await rows<{ id: string }>('SELECT id FROM bar_sales WHERE tab_id = ?', id))[0]!.id
    await expect(env.DB.prepare('UPDATE bar_sales SET tab_id = NULL WHERE id = ?').bind(onTab).run()).rejects.toThrow(/charged once/)
    await expect(env.DB.prepare("UPDATE bar_sales SET intent_id = 'pay_x' WHERE id = ?").bind(onTab).run()).rejects.toThrow(/paid by the tab/)
  })
})

describe('switching bar tabs off (ruling 15)', () => {
  it('keeps a settle-only sheet while tabs are open, and opens and charges no more', async () => {
    const left = (await open('Late Lee')).body.id as string
    await commit(unit => changeSetting(unit.view(), 'bar.tabs.enabled', false, { reason: 'test' }))
    try {
      const listed = (await send('GET', `/api/bar/tabs?outlet=${s.outlet}`)).body
      expect(listed).toMatchObject({ enabled: false, settleOnly: true, mayOpen: false, mayPick: false })
      expect(listed.tabs.map((t: { id: string }) => t.id)).toContain(left)
      expect((await open('Later Lou')).body.code).toBe('bar.tabs.off')
    }
    finally {
      await commit(unit => changeSetting(unit.view(), 'bar.tabs.enabled', true, { reason: 'test' }))
    }
  })

  it('still closes a floating tab that owes nothing, so it holds nothing open', async () => {
    const empty = (await open('Empty Eve')).body.id as string
    await commit(unit => changeSetting(unit.view(), 'bar.tabs.enabled', false, { reason: 'test' }))
    try {
      const closed = await send('POST', `/api/bar/tabs/${empty}/close`, {})
      expect(closed.status, JSON.stringify(closed.body)).toBe(200)
      expect((await tab(empty)).state).toBe('settled')
    }
    finally {
      await commit(unit => changeSetting(unit.view(), 'bar.tabs.enabled', true, { reason: 'test' }))
    }
  })
})
