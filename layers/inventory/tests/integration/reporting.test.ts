// Reporting (INV-42, INV-43; I-41, I-42): the insurance schedule for holders of the export ability
// only, the five figures as aggregates read under their abilities, and the counts behind the menu
// entries and the console home cards, each over the departments a person acts for.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { readMeasure } from '#modules/core'
import { call, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import scheduleRoute from '../../server/api/inventory/items/schedule.csv.get'
import listRoute from '../../server/api/inventory/items/index.get'
import itemRoute from '../../server/api/inventory/items/[id]/index.get'
import homeRoute from '../../../core/server/api/core/home.get'
import dueRoute from '../../server/api/inventory/inspections/index.get'
import requested from '../../server/contributions/core.count/loans-requested'
import overdueLoans from '../../server/contributions/core.count/loans-overdue'
import overdueInspections from '../../server/contributions/core.count/inspections-overdue'
import dueSoon from '../../server/contributions/core.count/inspections-soon'
import { at, item, NOV_24, ready, request, shelf, type Shelf } from './stage'

const app = server({
  'GET /api/inventory/items/schedule.csv': scheduleRoute,
  'GET /api/inventory/items': listRoute,
  'GET /api/inventory/items/:id': itemRoute,
  'GET /api/core/home': homeRoute,
  'GET /api/inventory/inspections': dueRoute,
})

const on = (ability: string, s: Shelf) => ({ ability, via: 'role', record: { type: 'inventory.department', id: s.departmentId } })
const scoped = (s: Shelf, abilities: string[]) => person([], { grants: abilities.map(a => on(a, s)) } as any)
const get = async (path: string, actor: ReturnType<typeof person>) => {
  const response = await call(app, 'GET', path, { actor })
  return { status: response.status, text: await response.text() }
}
const kind = async () => {
  const id = newId('kik')
  await rows('INSERT INTO inventory_inspection_kinds (id, name, interval_days, created_at, updated_at) VALUES (?, ?, 365, 0, 0)', id, `PAT ${id}`)
  return id
}
const due = (itemId: string, kindId: string, on: string | null, last: string | null = null) =>
  rows('INSERT INTO inventory_inspection_dues (item_id, kind_id, source, next_due_on, last_inspection_id) VALUES (?, ?, \'item\', ?, ?)', itemId, kindId, on, last)
const inspected = async (itemId: string, kindId: string, doneOn: string, result = 'pass', supersedes: string | null = null) => {
  const id = newId('kin')
  await rows('INSERT INTO inventory_inspections (id, item_id, kind_id, done_on, result, supersedes_id, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, itemId, kindId, doneOn, result, supersedes, newId('acc'), Date.now())
  return id
}
const reader = person(['inventory.item.view', 'inventory.loan.view'])
const period = { from: '2026-11-01', to: '2026-12-31' }
const figure = (id: string, query: Partial<Parameters<typeof readMeasure>[1]> = {}, actor = reader) =>
  inContext(() => readMeasure(`inventory.${id}`, { ...period, by: [], ...query }, actor), actor) as Promise<any>
const valueFor = (answer: any, key: string, value: string) => answer.rows.find((r: any) => r.keys[key] === value)?.value ?? 0

let s: Shelf
let lamp: string

beforeAll(async () => {
  await ready()
  s = await shelf()
  lamp = await item(s)
  await rows('UPDATE inventory_items SET replacement_value = 12550, serial_number = \'SN-42\', make = \'Strand\' WHERE id = ?', lamp)
  await item(s, { quantity: 12 })
  await item(s, { state: 'disposed' })
})

afterAll(() => setClock(undefined))

describe('the insurance schedule (INV-42, I-41)', () => {
  it('gives a holder of the export ability every item still on the books, with values', async () => {
    const exporter = scoped(s, ['inventory.item.export'])
    const { status, text } = await get('/api/inventory/items/schedule.csv', exporter)
    expect(status, text).toBe(200)
    const lines = text.trim().split('\r\n')
    expect(lines[0]).toContain('Replacement value')
    expect(lines).toHaveLength(3)
    expect(lines.find(l => l.includes('SN-42'))).toContain('125.50')
    expect((await rows('SELECT count(*) AS n FROM core_audit WHERE action = \'export\' AND ability = \'inventory.item.export\' AND actor_account_id = ?', exporter.accountId))[0]).toEqual({ n: 1 })
    const list = JSON.parse((await get('/api/inventory/items', exporter)).text)
    expect(list.exportable).toBe(true)
    expect(JSON.parse((await get(`/api/inventory/items/${lamp}`, exporter)).text).item.staff).toMatchObject({ serialNumber: 'SN-42', replacementValue: 12550 })
  })

  it('refuses anyone without it, and names no value to a viewer', async () => {
    const viewer = scoped(s, ['inventory.item.view'])
    expect((await get('/api/inventory/items/schedule.csv', viewer)).status).toBe(403)
    expect(JSON.parse((await get('/api/inventory/items', viewer)).text).exportable).toBe(false)
    expect(JSON.parse((await get(`/api/inventory/items/${lamp}`, viewer)).text).item.staff).toBeNull()
  })
})

describe('the figures (INV-43, I-42)', () => {
  it('counts items on the books by department and category, never disposed ones', async () => {
    const answer = await figure('items', { by: ['inventory.department'] })
    expect(valueFor(answer, 'inventory.department', s.departmentId)).toBe(2)
    expect(answer.rows.every((r: any) => Object.keys(r).sort().join() === 'keys,value')).toBe(true)
  })

  it('counts inspections due, overdue and done by kind, a correction once', async () => {
    const t = await shelf()
    const kindId = await kind()
    const [soon, late, failed, later] = [await item(t), await item(t), await item(t), await item(t)]
    await due(soon, kindId, '2026-12-01')
    await due(late, kindId, '2026-11-01')
    const failure = await inspected(failed, kindId, '2026-11-20', 'fail')
    await due(failed, kindId, null, failure)
    await due(later, kindId, '2027-03-01')
    const first = await inspected(soon, kindId, '2026-11-10')
    await inspected(soon, kindId, '2026-11-11', 'pass', first)
    const by = { by: ['inventory.inspection-kind'] as any }
    expect(valueFor(await figure('inspections-due', by), 'inventory.inspection-kind', kindId)).toBe(1)
    expect(valueFor(await figure('inspections-overdue', by), 'inventory.inspection-kind', kindId)).toBe(2)
    expect(valueFor(await figure('inspections-done', by), 'inventory.inspection-kind', kindId)).toBe(2)
    const months = await figure('inspections-done', { by: ['month'], filter: undefined })
    expect(months.rows.map((r: any) => r.keys.month)).toContain('2026-11')
  })

  it('counts loans out by department, and narrows to a production', async () => {
    const t = await shelf()
    const loan = await request(t, 3, 5, [{ itemId: await item(t) }])
    await rows('UPDATE inventory_loans SET state = \'out\' WHERE id = ?', loan.id)
    expect(valueFor(await figure('loans-out', { by: ['inventory.department'] }), 'inventory.department', t.departmentId)).toBe(1)
    expect(await figure('loans-out', { scope: { season: 'nope' } })).toEqual({ state: 'unsupported' })
  })

  it('refuses a reader without the ability', async () => {
    await expect(figure('items', {}, person(['inventory.fault.report']))).rejects.toMatchObject({ code: 'core.access.denied' })
    await expect(figure('loans-out', {}, person(['inventory.item.view']))).rejects.toMatchObject({ code: 'core.access.denied' })
  })
})

describe('counts and home cards (part 5, S16)', () => {
  it('counts requests, overdue loans and inspections only in the person\'s departments', async () => {
    const t = await shelf()
    const desk = scoped(t, ['inventory.loan.approve', 'inventory.loan.issue', 'inventory.inspection.record'])
    const other = scoped(s, ['inventory.loan.approve', 'inventory.loan.issue', 'inventory.inspection.record'])
    await request(t, 3, 5, [{ itemId: await item(t) }])
    const out = await request(t, 3, 5, [{ itemId: await item(t) }])
    await rows('UPDATE inventory_loans SET state = \'out\' WHERE id = ?', out.id)
    setClock(at(7))
    const kindId = await kind()
    await due(await item(t), kindId, '2027-01-01')
    await due(await item(t), kindId, '2027-01-25')
    await due(await item(t), kindId, '2027-02-10') // next month, but within remind-before as the list counts it
    await due(await item(t), kindId, '2027-03-01')
    const counts = async (actor: any) => inContext(async () => [await requested.value(actor), await overdueLoans.value(actor), await overdueInspections.value(actor), await dueSoon.value(actor)], actor)
    expect(await counts(desk)).toEqual([1, 1, 1, 3])
    expect(JSON.parse((await get('/api/inventory/inspections', desk)).text).dues).toHaveLength(3)
    expect(await counts(other)).toEqual([0, 0, 0, 0])

    // A home card opens on a grant anywhere; record-scoped grants count only beside the record (kit rule).
    const lead = person(['inventory.loan.approve', 'inventory.loan.issue', 'inventory.inspection.record'])
    const cards = async (actor: any) => JSON.parse((await get('/api/core/home?home=console', actor)).text).cards.filter((c: any) => c.id.startsWith('inventory.'))
    const shown = await cards(lead)
    expect(shown.map((c: any) => [c.id, c.component, c.urgency])).toEqual([
      ['inventory.overdue-kit', 'InventoryOverdueCard', 'today'],
      ['inventory.loan-requests', 'InventoryRequestsCard', 'today'],
      ['inventory.inspections-due', 'InventoryInspectionsCard', 'info'],
    ])
    expect(shown.map((c: any) => c.count >= 1)).toEqual([true, true, true])
    expect(await cards(person(['inventory.item.view']))).toEqual([])
    setClock(NOV_24)
  })
})
