// "Open and add" in one request, and closing an empty tab (ruling 16): a refused charge opens no tab,
// and whoever may open tabs closes one that owes nothing, its opener included.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import tabsPost from '../../server/api/bar/tabs/index.post'
import closeTabPost from '../../server/api/bar/tabs/[id]/close.post'
import tabGet from '../../server/api/bar/tabs/[id]/index.get'
import listGet from '../../server/api/bar/tabs/list.get'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'

const NOW = Date.UTC(2026, 10, 30, 21) // not-policy: a test's moment
const handle = server({
  'POST /api/bar/tabs': tabsPost,
  'POST /api/bar/tabs/:id/close': closeTabPost,
  'GET /api/bar/tabs/list': listGet,
  'GET /api/bar/tabs/:id': tabGet,
})
const seller = person(['bar.sale.sell', 'bar.tab.open'], { reassertedAt: NOW })

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function send(path: string, body: unknown) {
  const response = await call(handle, 'POST', path, { actor: seller, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
const s = { outlet: '', crisps: '' }
const basket = (quantity: number) => ({ outletId: s.outlet, clientKey: newId('key'), lines: [{ variantId: s.crisps, quantity }], expectedTotalMinor: 150 * quantity })
const tabsNamed = (name: string) => rows<{ id: string, state: string, total_minor: number }>('SELECT id, state, total_minor FROM bar_tabs WHERE holder_name = ?', name)

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  await commit(async unit => standardListener({ payload: { moduleId: 'bar' } } as any, unit.view()))
  await commit(async (unit) => {
    const v = unit.view()
    const categoryId = addCategory(v, { name: 'Open-and-add snacks' })
    s.crisps = (await addProduct(v, { categoryId, name: 'Open-and-add crisps' }, { amountMinor: 150 }, seller.accountId!)).variantId
    s.outlet = addOutlet(v, { name: 'Open-and-add bar', kind: 'bar' })
  })
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await commit(unit => changeSetting(unit.view(), 'bar.tabs.enabled', true, { reason: 'test' }))
})

describe('open and add in one request (ruling 16)', () => {
  it('opens no tab when the charge is refused, and opens it with the sale on it when it is not', async () => {
    const refused = await send('/api/bar/tabs', { outletId: s.outlet, name: 'Sam', basket: basket(40) })
    expect(refused.body.code).toBe('bar.tab.over-limit')
    expect(await tabsNamed('Sam')).toEqual([])

    const made = await send('/api/bar/tabs', { outletId: s.outlet, name: 'Sam', basket: basket(2) })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(made.body).toMatchObject({ id: expect.any(String), totalMinor: 300 })
    expect(await tabsNamed('Sam')).toEqual([{ id: made.body.id, state: 'open', total_minor: 300 }])
    expect(await rows('SELECT state FROM bar_sales WHERE tab_id = ?', made.body.id)).toEqual([{ state: 'awaiting_payment' }])
  })

  it('refuses a basket from another outlet than the tab\'s', async () => {
    const elsewhere = await commit(async unit => addOutlet(unit.view(), { name: 'Other open-and-add bar', kind: 'bar' }))
    const refused = await send('/api/bar/tabs', { outletId: elsewhere, name: 'Kit', basket: basket(1) })
    expect(refused.body.code).toBe('bar.tab.other-outlet')
    expect(await tabsNamed('Kit')).toEqual([])
  })
})

describe('closing an empty tab (ruling 16)', () => {
  it('lets the person who opened it close a tab that owes nothing, and refuses one that owes something', async () => {
    const empty = (await send('/api/bar/tabs', { outletId: s.outlet, name: 'Empty Ellis' })).body.id
    expect((await send(`/api/bar/tabs/${empty}/close`, {})).status).toBe(200)
    expect(await tabsNamed('Empty Ellis')).toEqual([{ id: empty, state: 'settled', total_minor: 0 }])
    expect((await send(`/api/bar/tabs/${empty}/close`, {})).body.code).toBe('bar.tab.not-empty')

    const owing = (await send('/api/bar/tabs', { outletId: s.outlet, name: 'Owing Olu', basket: basket(1) })).body.id
    expect((await send(`/api/bar/tabs/${owing}/close`, {})).body.code).toBe('bar.tab.not-empty')
  })

  it('says a tab closed empty was closed with nothing owed, not paid (ruling 4)', async () => {
    const empty = (await send('/api/bar/tabs', { outletId: s.outlet, name: 'Empty Ezra' })).body.id
    expect((await send(`/api/bar/tabs/${empty}/close`, {})).status).toBe(200)
    const viewer = person(['bar.tab.view'])
    const page = await call(handle, 'GET', `/api/bar/tabs/${empty}`, { actor: viewer })
    expect((await page.json() as any).tab).toMatchObject({ state: 'settled', closedEmpty: true })
    const listed = await call(handle, 'GET', '/api/bar/tabs/list?name=Ezra', { actor: viewer })
    expect((await listed.json() as any).rows).toEqual([expect.objectContaining({ id: empty, closedEmpty: true })])
  })
})
