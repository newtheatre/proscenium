// Low and Out (BAR-38, T-I25): the till's menu says a size is out where the outlet's stock cannot make
// one and low where an item is below its reorder level; a crossing is announced and sent once, and again
// only after the item has been back at or above its level.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId, setAccessProvider, setClock } from '#kit'
import { call, env, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import menuGet from '../../server/api/bar/till/menu.get'
import watchStock from '../../server/tasks/watch-stock'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'
import { addLocation, addStockItem, setRecipe, writeMovements } from '../../server/stock'

const NOW = Date.UTC(2026, 10, 17, 20) // not-policy: a test's moment
const handle = server({ 'GET /api/bar/till/menu': menuGet })
const seller = person(['bar.sale.sell'])
const keeper = newId('acc')
const bar = { outlet: '', location: '', keg: '', crisps: '', pint: '', bag: '' }

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
const move = (itemId: string, quantity: number) => commit(async unit => writeMovements(unit.view(), [{ itemId, locationId: bar.location, kind: quantity > 0 ? 'delivery' : 'adjustment', quantity, sourceType: 'test', sourceId: newId('src'), key: newId('key'), by: null }], NOW))
async function stockOnTill(): Promise<Record<string, string>> {
  const response = await call(handle, 'GET', `/api/bar/till/menu?outlet=${bar.outlet}`, { actor: seller })
  const body = await response.json() as any
  expect(response.status, JSON.stringify(body)).toBe(200)
  return body.stock
}
const watch = () => commit(unit => (watchStock as unknown as (unit: unknown) => Promise<void>)(unit.view()))
const announced = async () => (await rows<{ n: number }>("SELECT count(*) AS n FROM core_events WHERE name = 'bar.stock-item.ran-low' AND record_id = ?", bar.keg))[0]!.n
const told = async () => (await rows<{ n: number }>("SELECT count(*) AS n FROM core_notifications WHERE type_key = 'bar.stock-item-low' AND account_id = ?", keeper))[0]!.n

beforeAll(async () => {
  setClock(NOW)
  await setModule('bar', true)
  // Someone who takes deliveries, so holdersOf finds them.
  const roleId = newId('rol')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, \'Cellar Keeper\', \'self\', ?, ?)').bind(keeper, NOW, NOW).run()
  await env.DB.prepare('INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, \'Cellar\', 0, 1, 0, \'none\', ?)').bind(roleId, `cellar-${roleId.slice(-8)}`, NOW).run()
  await env.DB.prepare('INSERT INTO core_role_abilities (role_id, ability) VALUES (?, \'bar.stock.receive\')').bind(roleId).run()
  await env.DB.prepare('INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, \'site\', ?, \'acc_testgranter\', ?)').bind(newId('gra'), keeper, roleId, NOW - 1000, NOW - 1000).run()
  setAccessProvider({ ...testAccess, grants: async actor => (actor.accountId === keeper ? [{ ability: 'bar.stock.receive', via: 'role' }] : actor.grants ?? []) as never })

  await commit(unit => standardListener({ payload: { moduleId: 'bar' } } as any, unit.view()))
  bar.location = await commit(async unit => addLocation(unit.view(), { name: 'Low cellar' }))
  bar.keg = await commit(unit => addStockItem(unit.view(), { name: 'Low lager keg', baseUnit: 'ml', packSize: 50000, packName: 'Keg', countUnitSize: 568, reorderLevel: 5000 }))
  bar.crisps = await commit(unit => addStockItem(unit.view(), { name: 'Low crisps', baseUnit: 'each', packSize: 24, packName: 'Box', countUnitSize: 1 }))
  await commit(async (unit) => {
    const v = unit.view()
    const categoryId = addCategory(v, { name: 'Low things' })
    bar.pint = (await addProduct(v, { categoryId, name: 'Low lager' }, { name: 'Pint', amountMinor: 450 }, seller.accountId!)).variantId
    bar.bag = (await addProduct(v, { categoryId, name: 'Low crisps' }, { amountMinor: 120 }, seller.accountId!)).variantId
    bar.outlet = addOutlet(v, { name: 'Low bar', kind: 'bar', stockLocationId: bar.location })
  })
  await commit(unit => setRecipe(unit.view(), bar.pint, { lines: [{ stockItemId: bar.keg, quantity: 568 }] }))
  await commit(unit => setRecipe(unit.view(), bar.bag, { lines: [{ stockItemId: bar.crisps, quantity: 1 }] }))
  await move(bar.keg, 6000)
})

afterAll(() => setAccessProvider(testAccess))

describe('Low and Out on the till (BAR-38)', () => {
  it('says out where the outlet cannot make one, low below the reorder level, and nothing otherwise', async () => {
    expect(await stockOnTill()).toEqual({ [bar.bag]: 'out' })
    await move(bar.crisps, 1)
    await move(bar.keg, -1500)
    expect(await stockOnTill()).toEqual({ [bar.pint]: 'low' })
  })
})

describe('the low-stock notice (BAR-38, T-I25)', () => {
  it('announces a crossing once and tells whoever takes deliveries', async () => {
    await watch()
    await watch()
    expect(await announced()).toBe(1)
    expect(await told()).toBe(1)
    expect((await rows<{ ran_low_at: number | null }>('SELECT ran_low_at FROM bar_stock_items WHERE id = ?', bar.keg))[0]!.ran_low_at).toBe(NOW)
  })

  it('announces again only after the item has been back at or above its level', async () => {
    await move(bar.keg, -100)
    await watch()
    expect(await announced()).toBe(1)
    await move(bar.keg, 2000)
    await watch()
    expect((await rows<{ ran_low_at: number | null }>('SELECT ran_low_at FROM bar_stock_items WHERE id = ?', bar.keg))[0]!.ran_low_at).toBeNull()
    await move(bar.keg, -2000)
    setClock(NOW + 600_000) // not-policy: ten minutes on
    await watch()
    expect(await announced()).toBe(2)
    expect(await told()).toBe(2)
  })

  it('leaves alone an item with no reorder level, however little there is', async () => {
    expect((await rows<{ n: number }>("SELECT count(*) AS n FROM core_events WHERE name = 'bar.stock-item.ran-low' AND record_id = ?", bar.crisps))[0]!.n).toBe(0)
  })
})
