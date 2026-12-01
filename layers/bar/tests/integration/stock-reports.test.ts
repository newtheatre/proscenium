// Stock reports (BAR-43, T-I28): the movement report runs from the level before a range to the level
// after it, by kind of movement; run to now, its closing level equals the level table. On hand is
// valued at last cost; wastage is by reason and item.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { ensureVocabularies } from '../../../core/server/vocabularies/service'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import reportsGet from '../../server/api/bar/stock/reports.get'
import { addLocation, addStockItem, writeMovements } from '../../server/stock'
import { wasteStock } from '../../server/stock-moves'

const at = (day: number, hour = 20) => Date.UTC(2026, 10, day, hour) // not-policy: GMT in November
const handle = server({ 'GET /api/bar/stock/reports': reportsGet })
const keeper = person(['bar.stock.view', 'bar.stock.waste'])
const nobody = person(['core.production.view'])
const ids = { cellar: '', foyer: '', keg: '', crisps: '', broken: '' }

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function report(query: string, actor = keeper) {
  const response = await call(handle, 'GET', `/api/bar/stock/reports${query}`, { actor })
  return { status: response.status, body: await response.json() as any }
}
const move = (day: number, itemId: string, locationId: string, kind: 'delivery' | 'sale' | 'sale_reversal' | 'transfer_out' | 'transfer_in' | 'adjustment', quantity: number) =>
  commit(async unit => writeMovements(unit.view(), [{ itemId, locationId, kind, quantity, sourceType: 'test', sourceId: newId('src'), key: newId('key'), by: keeper.accountId! }], at(day)))

beforeAll(async () => {
  setClock(at(10))
  await setModule('bar', true)
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await inContext(() => ensureVocabularies())
  ids.broken = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.wastage-reason' AND slug = 'broken'"))[0]!.id
  ids.cellar = await commit(async unit => addLocation(unit.view(), { name: 'Reports cellar' }))
  ids.foyer = await commit(async unit => addLocation(unit.view(), { name: 'Reports foyer' }))
  ids.keg = await commit(unit => addStockItem(unit.view(), { name: 'Reports lager keg', baseUnit: 'ml', packSize: 50000, packName: 'Keg', countUnitSize: 568, costMinor: 10000 }))
  ids.crisps = await commit(unit => addStockItem(unit.view(), { name: 'Reports crisps', baseUnit: 'each', packSize: 24, packName: 'Box', countUnitSize: 1 }))

  await move(10, ids.keg, ids.cellar, 'delivery', 50000)
  await move(10, ids.crisps, ids.cellar, 'delivery', 48)
  await move(12, ids.keg, ids.cellar, 'sale', -1136)
  await move(13, ids.keg, ids.cellar, 'sale_reversal', 568)
  setClock(at(14))
  await commit(unit => wasteStock(unit.view(), { locationId: ids.cellar, reasonTermId: ids.broken, lines: [{ stockItemId: ids.keg, quantity: 1000 }, { stockItemId: ids.crisps, quantity: 2 }] }, keeper.accountId!))
  await move(15, ids.keg, ids.cellar, 'transfer_out', -2000)
  await move(15, ids.keg, ids.foyer, 'transfer_in', 2000)
  await move(18, ids.keg, ids.cellar, 'adjustment', -32)
  setClock(at(30))
})

describe('stock reports (BAR-43)', () => {
  it('moves each item from the level before the range to the level after it, by kind', async () => {
    const r = await report('?from=2026-11-12&to=2026-11-16')
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const keg = r.body.movement.find((m: any) => m.stockItemId === ids.keg && m.locationId === ids.cellar)
    expect(keg).toMatchObject({ opening: 50000, delivered: 0, sold: 568, wasted: 1000, adjusted: 0, moved: -2000, closing: 50000 - 568 - 1000 - 2000 })
    expect(r.body.movement.find((m: any) => m.stockItemId === ids.keg && m.locationId === ids.foyer)).toMatchObject({ opening: 0, moved: 2000, closing: 2000 })
    for (const m of r.body.movement) expect(m.opening + m.delivered - m.sold - m.wasted + m.adjusted + m.moved).toBe(m.closing)
  })

  it('closes on the level table when run to now (T-I28)', async () => {
    const r = await report('?from=2026-11-01&to=2026-11-30')
    const levels = await rows<{ stock_item_id: string, location_id: string, quantity: number }>('SELECT stock_item_id, location_id, quantity FROM bar_stock_levels WHERE stock_item_id IN (?, ?)', ids.keg, ids.crisps)
    expect(levels.length).toBe(3)
    for (const l of levels) expect(r.body.movement.find((m: any) => m.stockItemId === l.stock_item_id && m.locationId === l.location_id).closing).toBe(l.quantity)
    expect(r.body.movement.find((m: any) => m.stockItemId === ids.keg && m.locationId === ids.cellar)).toMatchObject({ opening: 0, delivered: 50000, adjusted: -32 })
  })

  it('values what is on hand at last cost, and leaves it unvalued with no cost', async () => {
    const r = await report(`?location=${ids.cellar}`)
    expect(r.body.onHand.find((h: any) => h.stockItemId === ids.keg)).toMatchObject({ quantity: 46400, valueMinor: 9280 })
    expect(r.body.onHand.find((h: any) => h.stockItemId === ids.crisps)).toMatchObject({ quantity: 46, valueMinor: null })
    expect(r.body.onHand.every((h: any) => h.locationId === ids.cellar)).toBe(true)
    expect(r.body).toMatchObject({ from: '2026-11-01', to: '2026-11-30' })
  })

  it('gives wastage by reason and item, and counts nothing outside the range', async () => {
    const r = await report('?from=2026-11-14&to=2026-11-14')
    expect(r.body.wastage.map((w: any) => [w.name, w.quantity, w.valueMinor])).toEqual([['Reports crisps', 2, null], ['Reports lager keg', 1000, 200]])
    expect(new Set(r.body.wastage.map((w: any) => w.reason)).size).toBe(1)
    expect((await report('?from=2026-11-15&to=2026-11-16')).body.wastage).toEqual([])
    expect(r.body.variance).toEqual([])
  })

  it('is for those who may see stock, and refuses a range that ends before it starts', async () => {
    expect((await report('', nobody)).status).toBe(403)
    expect((await report('?from=2026-11-16&to=2026-11-12')).status).toBe(422)
  })
})
