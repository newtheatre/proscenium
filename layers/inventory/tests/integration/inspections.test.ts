// Inspections (INV-28 to INV-34; N2, N3, N5, N6, N8, N9, F4, R2; I-27, I-28, I-30, I-31, I-33): a
// pass sets the next date, a fail takes the item out with a fault, a pass brings it back only when
// nothing else holds it out, corrections supersede, inspectors must qualify, and the weekly digest.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId, setAccessProvider, setClock, type UnitView } from '#kit'
import { call, env, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import recordRoute from '../../server/api/inventory/items/[id]/inspections.post'
import duesRoute from '../../server/api/inventory/items/[id]/dues.post'
import readItem from '../../server/api/inventory/items/[id]/index.get'
import listRoute from '../../server/api/inventory/inspections/index.get'
import scanRoute from '../../server/api/inventory/inspections/scan.get'
import { remindInspections } from '../../server/inspection-reminders'
import { item, NOV_24, ready, shelf, type Shelf } from './stage'

const app = server({
  'POST /api/inventory/items/:id/inspections': recordRoute,
  'POST /api/inventory/items/:id/dues': duesRoute,
  'GET /api/inventory/items/:id': readItem,
  'GET /api/inventory/inspections': listRoute,
  'GET /api/inventory/inspections/scan': scanRoute,
})

const tester = person(['inventory.inspection.record', 'inventory.item.edit'])
const TODAY = '2026-11-24'
const NEED = 'fact:front-of-house.on-shift'
const holding = new Map<string, string>()

async function req<T = any>(method: string, path: string, body?: unknown, actor = tester): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const code = (r: { body: any }) => r.body?.code ?? r.body?.data?.code
const ok = (r: { status: number, body: any }) => {
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body
}
const record = (itemId: string, body: Record<string, unknown>, actor = tester) =>
  req('POST', `/api/inventory/items/${itemId}/inspections`, { doneOn: TODAY, ...body }, actor)

/** An inspection kind on the shelf's category, with the item's due written as setup would. */
async function kind(s: Shelf, fields: { interval?: number, requirements?: string[], contractor?: boolean } = {}): Promise<string> {
  const id = newId('kik')
  await rows('INSERT INTO inventory_inspection_kinds (id, name, interval_days, inspector_requirements, contractor_allowed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, `Kind ${id.slice(-6)}`, fields.interval ?? 365, JSON.stringify(fields.requirements ?? []), fields.contractor === false ? 0 : 1, Date.now(), Date.now())
  await rows('INSERT INTO inventory_category_inspections (category_id, kind_id) VALUES (?, ?)', s.categoryId, id)
  return id
}
const due = (itemId: string, kindId: string, nextDueOn: string | null = TODAY) =>
  rows('INSERT INTO inventory_inspection_dues (item_id, kind_id, source, next_due_on) VALUES (?, ?, \'category\', ?)', itemId, kindId, nextDueOn)
const dueOf = async (itemId: string, kindId: string) =>
  (await rows<{ applies: number, next_due_on: string | null, last_inspection_id: string | null }>('SELECT applies, next_due_on, last_inspection_id FROM inventory_inspection_dues WHERE item_id = ? AND kind_id = ?', itemId, kindId))[0]!
const itemState = async (id: string) => (await rows<{ state: string, out_of_service_reason: string | null }>('SELECT state, out_of_service_reason FROM inventory_items WHERE id = ?', id))[0]!
const events = (itemId: string) => rows<{ kind: string, reason: string | null }>('SELECT kind, reason FROM inventory_item_events WHERE item_id = ? ORDER BY at, rowid', itemId)
const announced = async (name: string, itemId: string) =>
  (await rows<{ n: number }>('SELECT count(*) AS n FROM core_events WHERE name = ? AND record_id = ?', name, itemId))[0]!.n

async function testItem(s?: Shelf): Promise<{ s: Shelf, itemId: string, kindId: string }> {
  const shelfOf = s ?? await shelf()
  const kindId = await kind(shelfOf, { interval: 365 })
  const itemId = await item(shelfOf)
  await due(itemId, kindId)
  return { s: shelfOf, itemId, kindId }
}

beforeAll(async () => {
  await ready()
  await setModule('front-of-house', true)
  setAccessProvider({ ...testAccess, grants: async actor => (actor.accountId && holding.has(actor.accountId) ? [{ ability: holding.get(actor.accountId)!, via: 'role' }] : actor.grants ?? []) as never })
})
afterAll(() => {
  setAccessProvider(testAccess)
  setClock(undefined)
})

describe('recording results (INV-29, INV-30; N2, N6)', () => {
  it('I-27: a pass sets the next date to the pass date plus the interval', async () => {
    const { itemId, kindId } = await testItem()
    const answer = ok(await record(itemId, { kindId, result: 'pass', readings: '0.08 ohm' }))
    expect(answer).toMatchObject({ restored: false, stillOut: [] })
    expect(await dueOf(itemId, kindId)).toEqual({ applies: 1, next_due_on: '2027-11-24', last_inspection_id: answer.inspectionId })
    expect(await events(itemId)).toEqual([{ kind: 'inspected', reason: 'pass' }])
    expect(await announced('inventory.inspection.recorded', itemId)).toBe(1)
  })

  it('I-28: a fail takes the item out, clears the date and opens a fault, in the same save', async () => {
    const { itemId, kindId } = await testItem()
    ok(await record(itemId, { kindId, result: 'fail', fault: 'Cracked plug' }))
    expect(await itemState(itemId)).toEqual({ state: 'out-of-service', out_of_service_reason: 'inspection-failed' })
    expect((await dueOf(itemId, kindId)).next_due_on).toBeNull()
    expect(await rows('SELECT state, source, takes_out_of_service, description FROM inventory_faults WHERE item_id = ?', itemId)).toEqual([
      { state: 'open', source: 'inspection', takes_out_of_service: 1, description: 'Cracked plug' },
    ])
    expect((await events(itemId)).map(e => e.kind)).toEqual(['inspected', 'out-of-service', 'fault-reported'])
    expect(await announced('inventory.item.withdrawn', itemId)).toBe(1)
  })

  it('refuses a result before it is done, and an item that is not due this kind', async () => {
    const { itemId, kindId } = await testItem()
    expect(code(await record(itemId, { kindId, result: 'pass', doneOn: '2026-11-25' }))).toBe('inventory.inspection.future')
    expect(code(await record(itemId, { kindId: newId('kik'), result: 'pass' }))).toBe('inventory.inspection.not-due')
  })
})

describe('coming back into service (INV-31; N8, F4)', () => {
  it('a pass after a fail brings the item back when nothing else holds it out', async () => {
    const { itemId, kindId } = await testItem()
    ok(await record(itemId, { kindId, result: 'fail' }))
    await rows('UPDATE inventory_faults SET state = \'repaired\', closed_at = 1 WHERE item_id = ?', itemId)
    const answer = ok(await record(itemId, { kindId, result: 'pass' }))
    expect(answer).toMatchObject({ restored: true, stillOut: [] })
    expect(await itemState(itemId)).toEqual({ state: 'active', out_of_service_reason: null })
    expect(await announced('inventory.item.restored', itemId)).toBe(1)
  })

  it('I-30: stays out while a fault is open or another kind failed, and names what remains', async () => {
    const { s, itemId, kindId } = await testItem()
    const other = await kind(s)
    await due(itemId, other)
    ok(await record(itemId, { kindId, result: 'fail' }))
    ok(await record(itemId, { kindId: other, result: 'fail' }))
    const [first, second] = await rows<{ id: string }>('SELECT id FROM inventory_faults WHERE item_id = ? ORDER BY created_at, rowid', itemId)
    const answer = ok(await record(itemId, { kindId, result: 'pass' }))
    expect(answer.restored).toBe(false)
    expect(answer.stillOut).toEqual(expect.arrayContaining([{ reason: 'fault', id: first!.id }, { reason: 'fault', id: second!.id }, expect.objectContaining({ reason: 'inspection', id: other })]))
    expect((await itemState(itemId)).state).toBe('out-of-service')
  })
})

describe('corrections (INV-32; N9, I-31)', () => {
  it('a result that supersedes another recomputes the due from the newest that counts, editing nothing', async () => {
    const { itemId, kindId } = await testItem()
    const wrong = ok(await record(itemId, { kindId, result: 'fail' })).inspectionId
    await rows('UPDATE inventory_faults SET state = \'written-off\', closed_at = 1 WHERE item_id = ?', itemId)
    const right = ok(await record(itemId, { kindId, result: 'pass', supersedesId: wrong }))
    expect(right.restored).toBe(true)
    expect(await dueOf(itemId, kindId)).toMatchObject({ next_due_on: '2027-11-24', last_inspection_id: right.inspectionId })
    expect(await rows('SELECT result FROM inventory_inspections WHERE id = ?', wrong)).toEqual([{ result: 'fail' }])
    expect(code(await record(itemId, { kindId, result: 'pass', supersedesId: wrong }))).toBe('inventory.inspection.superseded')
  })

  it('correcting a fail with a pass closes the fault the fail opened, and brings the item back (lane B\'s review, I4)', async () => {
    const { itemId, kindId } = await testItem()
    const wrong = ok(await record(itemId, { kindId, result: 'fail' })).inspectionId
    const right = ok(await record(itemId, { kindId, result: 'pass', supersedesId: wrong }))
    expect(right).toMatchObject({ restored: true, stillOut: [] })
    expect(await rows('SELECT state, resolution FROM inventory_faults WHERE inspection_id = ?', wrong)).toEqual([{ state: 'repaired', resolution: 'Result corrected.' }])
    expect(await itemState(itemId)).toEqual({ state: 'active', out_of_service_reason: null })
    expect((await events(itemId)).map(e => e.kind)).toContain('fault-closed')
  })

  it('correcting an older result leaves the due on the newer one', async () => {
    const { itemId, kindId } = await testItem()
    const older = ok(await record(itemId, { kindId, result: 'pass', doneOn: '2026-01-10' })).inspectionId
    const newer = ok(await record(itemId, { kindId, result: 'pass' })).inspectionId
    ok(await record(itemId, { kindId, result: 'pass', doneOn: '2026-01-11', supersedesId: older }))
    expect(await dueOf(itemId, kindId)).toMatchObject({ next_due_on: '2027-11-24', last_inspection_id: newer })
  })
})

describe('who may inspect (INV-33; N5, I-33)', () => {
  it('refuses someone who lacks the kind\'s requirement, unless overridden; a contractor is named instead', async () => {
    const s = await shelf()
    const kindId = await kind(s, { requirements: [NEED] })
    const itemId = await item(s)
    await due(itemId, kindId)
    expect(code(await record(itemId, { kindId, result: 'pass' }))).toBe('inventory.requirement.not-met')
    expect((await record(itemId, { kindId, result: 'pass', override: true })).status).toBe(403)
    const overrider = person(['inventory.inspection.record', 'inventory.requirement.override'])
    const overridden = ok(await record(itemId, { kindId, result: 'pass', override: true }, overrider)).inspectionId
    expect(await rows('SELECT requirement_overridden_by FROM inventory_inspections WHERE id = ?', overridden)).toEqual([{ requirement_overridden_by: overrider.accountId }])
    const byFirm = ok(await record(itemId, { kindId, result: 'pass', contractor: 'Midlands PAT Ltd' })).inspectionId
    expect(await rows('SELECT contractor, requirement_overridden_by FROM inventory_inspections WHERE id = ?', byFirm)).toEqual([{ contractor: 'Midlands PAT Ltd', requirement_overridden_by: null }])
  })

  it('refuses a contractor where the kind does not accept one, and someone without the ability', async () => {
    const s = await shelf()
    const kindId = await kind(s, { contractor: false })
    const itemId = await item(s)
    await due(itemId, kindId)
    expect(code(await record(itemId, { kindId, result: 'pass', contractor: 'Midlands PAT Ltd' }))).toBe('inventory.inspection.no-contractor')
    expect((await record(itemId, { kindId, result: 'pass' }, person(['inventory.item.view']))).status).toBe(403)
  })
})

describe('excusing one item (INV-34; N3)', () => {
  it('excuses with a reason, refuses results while excused, and applies again from the last result', async () => {
    const { itemId, kindId } = await testItem()
    ok(await record(itemId, { kindId, result: 'pass', doneOn: '2026-06-01' }))
    expect((await req('POST', `/api/inventory/items/${itemId}/dues`, { kindId, applies: false })).status).toBe(422)
    ok(await req('POST', `/api/inventory/items/${itemId}/dues`, { kindId, applies: false, reason: 'not-electrical' }))
    expect(await dueOf(itemId, kindId)).toMatchObject({ applies: 0, next_due_on: null })
    expect((await events(itemId)).at(-1)).toEqual({ kind: 'edited', reason: 'excused-not-electrical' })
    expect(code(await record(itemId, { kindId, result: 'pass' }))).toBe('inventory.inspection.excused')
    ok(await req('POST', `/api/inventory/items/${itemId}/dues`, { kindId, applies: true }))
    expect(await dueOf(itemId, kindId)).toMatchObject({ applies: 1, next_due_on: '2027-06-01' })
  })

  it('needs item.edit to excuse', async () => {
    const { itemId, kindId } = await testItem()
    expect((await req('POST', `/api/inventory/items/${itemId}/dues`, { kindId, applies: false, reason: 'other' }, person(['inventory.inspection.record']))).status).toBe(403)
  })
})

describe('what is due, sessions and the digest (INV-28, INV-29; R2)', () => {
  it('lists failed and overdue first within each kind, leaves out what is excused or later, and shows the item page\'s history', async () => {
    const s = await shelf()
    const kindId = await kind(s)
    const [late, soon, later, excused, failed] = [await item(s), await item(s), await item(s), await item(s), await item(s)]
    await due(late, kindId, '2026-11-01')
    await due(soon, kindId, '2026-12-10')
    await due(later, kindId, '2027-06-01')
    await due(failed, kindId, TODAY)
    await rows('INSERT INTO inventory_inspection_dues (item_id, kind_id, source, applies) VALUES (?, ?, \'category\', 0)', excused, kindId)
    ok(await record(failed, { kindId, result: 'fail' }))
    const list = ok(await req('GET', '/api/inventory/inspections'))
    expect(list.dues.filter((d: any) => d.kindId === kindId).map((d: any) => [d.itemId, d.failed])).toEqual([[failed, true], [late, false], [soon, false]])
    const page = ok(await req('GET', `/api/inventory/items/${failed}`))
    expect(page.inspecting).toBe(true)
    expect(page.inspections).toMatchObject([{ kindId, result: 'fail', superseded: false }])
    expect(page.item.dues).toMatchObject([{ kindId, failed: true, source: 'category' }])
  })

  it('a session scan finds the item by its tag for the session\'s kind', async () => {
    const { itemId, kindId } = await testItem()
    const tag = (await rows<{ tag: string }>('SELECT tag FROM inventory_items WHERE id = ?', itemId))[0]!.tag
    expect(ok(await req('GET', `/api/inventory/inspections/scan?code=${encodeURIComponent(tag.toLowerCase())}&kind=${kindId}`))).toMatchObject({ itemId, nextDueOn: TODAY, lastResult: null, needs: [], canOverride: false })
    const label = encodeURIComponent(`https://theatre.example/console/inventory/items/${itemId}`)
    expect(ok(await req('GET', `/api/inventory/inspections/scan?code=${label}&kind=${kindId}`)).itemId).toBe(itemId)
    expect(code(await req('GET', `/api/inventory/inspections/scan?code=${encodeURIComponent(tag)}&kind=${newId('kik')}`))).toBe('inventory.inspection.not-due')
  })

  it('R2: tells each department\'s inspectors once, and a department with nothing due nothing', async () => {
    const inspector = newId('acc')
    const roleId = newId('rol')
    const now = NOV_24 - 1000
    await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, \'Pat Tester\', \'self\', ?, ?)').bind(inspector, now, now).run()
    await env.DB.prepare('INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, \'Testers\', 0, 1, 0, \'none\', ?)').bind(roleId, `testers-${roleId.slice(-8)}`, now).run()
    await env.DB.prepare('INSERT INTO core_role_abilities (role_id, ability) VALUES (?, \'inventory.inspection.record\')').bind(roleId).run()
    await env.DB.prepare('INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, \'site\', ?, \'acc_testgranter\', ?)').bind(newId('gra'), inspector, roleId, now, now).run()
    holding.set(inspector, 'inventory.inspection.record')
    await testItem()
    const run = () => inContext(async () => {
      const unit = createUnit()
      await remindInspections(unit.view() as UnitView)
      await unit.commit()
    })
    setClock(NOV_24)
    await run()
    await run()
    const sent = await rows<{ payload: string }>('SELECT payload FROM core_notifications WHERE type_key = \'inventory.inspections-due\' AND account_id = ?', inspector)
    const departments = (await rows<{ n: number }>(`SELECT count(DISTINCT c.department_id) AS n FROM inventory_inspection_dues u JOIN inventory_items i ON i.id = u.item_id
      JOIN inventory_categories c ON c.id = i.category_id LEFT JOIN inventory_inspections n ON n.id = u.last_inspection_id
      WHERE u.applies = 1 AND i.state IN ('active', 'out-of-service') AND (u.next_due_on <= '2026-12-24' OR n.result = 'fail')`))[0]!.n
    expect(sent.length).toBe(departments)
    expect(JSON.parse(sent[0]!.payload)).toMatchObject({ by: 'Thursday 24 December' })
  })

  it('R2: tells thirty departments in the one run, within the unit\'s statement limit', async () => {
    const shelves = []
    for (let i = 0; i < 30; i++) shelves.push((await testItem()).s.departmentId)
    setClock(NOV_24 + 7 * 86_400_000)
    await inContext(async () => {
      const unit = createUnit()
      await remindInspections(unit.view() as UnitView)
      await unit.commit()
    })
    setClock(NOV_24)
    const told = await rows<{ subject_id: string }>('SELECT DISTINCT subject_id FROM core_notifications WHERE type_key = \'inventory.inspections-due\' AND subject_id IN (SELECT value FROM json_each(?))', JSON.stringify(shelves))
    expect(told).toHaveLength(30)
  })
})
