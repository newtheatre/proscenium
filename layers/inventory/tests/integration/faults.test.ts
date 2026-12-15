// Faults (INV-36, INV-37; F1 to F4, R5): anyone who may report opens one by tag, an unsafe one takes
// the item out, a lead repairs, writes off, reopens or changes whether it is unsafe, and the item
// comes back only when nothing else holds it out.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId, setAccessProvider, setClock, type UnitView } from '#kit'
import { call, env, inContext, person, rows, server, testAccess } from '../../../../tests/integration/helpers'
import listRoute from '../../server/api/inventory/faults/index.get'
import reportRoute from '../../server/api/inventory/faults/index.post'
import itemRoute from '../../server/api/inventory/faults/item.get'
import readRoute from '../../server/api/inventory/faults/[id]/index.get'
import closeRoute from '../../server/api/inventory/faults/[id]/close.post'
import reopenRoute from '../../server/api/inventory/faults/[id]/reopen.post'
import unsafeRoute from '../../server/api/inventory/faults/[id]/unsafe.post'
import readItem from '../../server/api/inventory/items/[id]/index.get'
import { faultReported } from '../../server/fault-telling'
import { eraseAccount } from '../../../core/server/identity/erasure'
import { sweepRetention } from '../../server/retention'
import { item, NOV_24, ready, shelf } from './stage'

const app = server({
  'GET /api/inventory/faults': listRoute,
  'POST /api/inventory/faults': reportRoute,
  'GET /api/inventory/faults/item': itemRoute,
  'GET /api/inventory/faults/:id': readRoute,
  'POST /api/inventory/faults/:id/close': closeRoute,
  'POST /api/inventory/faults/:id/reopen': reopenRoute,
  'POST /api/inventory/faults/:id/unsafe': unsafeRoute,
  'GET /api/inventory/items/:id': readItem,
})

const volunteer = person(['inventory.fault.report'])
const lead = person(['inventory.fault.manage'])
const holding = new Map<string, string>()

async function req<T = any>(method: string, path: string, body?: unknown, actor = lead): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const code = (r: { body: any }) => r.body?.code ?? r.body?.data?.code
const ok = (r: { status: number, body: any }) => {
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body
}
const report = (itemId: string, fields: Record<string, unknown> = {}, actor = volunteer) =>
  req('POST', '/api/inventory/faults', { itemId, description: 'The lens is cracked', unsafe: true, ...fields }, actor)
const close = (faultId: string, body: Record<string, unknown>) => req('POST', `/api/inventory/faults/${faultId}/close`, body)
const itemState = async (id: string) => (await rows<{ state: string, out_of_service_reason: string | null, condition: string }>('SELECT state, out_of_service_reason, condition FROM inventory_items WHERE id = ?', id))[0]!
const faultOf = async (id: string) => (await rows<Record<string, unknown>>('SELECT state, takes_out_of_service, source, production_id, resolution, closed_at IS NOT NULL AS closed FROM inventory_faults WHERE id = ?', id))[0]!
const events = (itemId: string) => rows<{ kind: string, reason: string | null }>('SELECT kind, reason FROM inventory_item_events WHERE item_id = ? ORDER BY at, rowid', itemId)

beforeAll(async () => {
  await ready()
  setAccessProvider({ ...testAccess, grants: async actor => (actor.accountId && holding.has(actor.accountId) ? [{ ability: holding.get(actor.accountId)!, via: 'role' }] : actor.grants ?? []) as never })
})
afterAll(() => {
  setAccessProvider(testAccess)
  setClock(undefined)
})

describe('reporting (INV-36; F1)', () => {
  it('finds the item by tag or label, and an unsafe fault takes it out of service in the same save', async () => {
    const s = await shelf()
    const itemId = await item(s)
    const [{ tag }] = await rows<{ tag: string }>('SELECT tag FROM inventory_items WHERE id = ?', itemId)
    expect(ok(await req('GET', `/api/inventory/faults/item?code=${encodeURIComponent(tag!.toLowerCase())}`, undefined, volunteer))).toMatchObject({ itemId, tag })
    expect(ok(await req('GET', `/api/inventory/faults/item?code=${encodeURIComponent(`https://x.test/console/inventory/items/${itemId}`)}`, undefined, volunteer)).itemId).toBe(itemId)
    expect(code(await req('GET', '/api/inventory/faults/item?code=NOPE-1', undefined, volunteer))).toBe('inventory.item.no-tag')

    const answer = ok(await report(itemId))
    expect(answer.canManage).toBe(false)
    expect(await faultOf(answer.faultId)).toMatchObject({ state: 'open', takes_out_of_service: 1, source: 'report', closed: 0 })
    expect(await itemState(itemId)).toMatchObject({ state: 'out-of-service', out_of_service_reason: 'fault' })
    expect(await events(itemId)).toEqual([{ kind: 'fault-reported', reason: null }, { kind: 'out-of-service', reason: 'fault' }])
    expect((await rows('SELECT name FROM core_events WHERE name IN (\'inventory.fault.reported\', \'inventory.item.withdrawn\') AND (record_id = ? OR record_id = ?) ORDER BY name', answer.faultId, itemId)).length).toBe(2)
  })

  it('a cosmetic fault leaves the item in use; a show report\'s link names the production', async () => {
    const s = await shelf()
    const itemId = await item(s)
    const productionId = (await rows<{ id: string }>('SELECT id FROM core_productions LIMIT 1'))[0]?.id
    const cosmetic = ok(await report(itemId, { unsafe: false, ...(productionId ? { productionId } : {}) }))
    expect(await faultOf(cosmetic.faultId)).toMatchObject({ takes_out_of_service: 0, source: productionId ? 'show-report' : 'report', production_id: productionId ?? null })
    expect((await itemState(itemId)).state).toBe('active')
    expect(code(await report(itemId, { productionId: newId('prd') }))).toBe('inventory.fault.no-production')
  })

  it('refuses someone who may not report, and an item that has gone', async () => {
    const s = await shelf()
    expect((await report(await item(s), {}, person([]))).status).toBe(403)
    expect(code(await report(await item(s, { state: 'disposed' })))).toBe('inventory.fault.item-gone')
  })
})

describe('the repair queue (INV-37; F2, F3, F4)', () => {
  it('lists open faults unsafe first, and shows one with who reported it', async () => {
    const s = await shelf()
    const usable = ok(await report(await item(s), { unsafe: false }))
    const unsafe = ok(await report(await item(s)))
    const list = ok(await req('GET', '/api/inventory/faults'))
    const mine = list.faults.filter((f: { departmentId: string }) => f.departmentId === s.departmentId).map((f: { id: string }) => f.id)
    expect(mine).toEqual([unsafe.faultId, usable.faultId])
    expect(ok(await req('GET', `/api/inventory/faults/${unsafe.faultId}`)).fault).toMatchObject({ unsafe: true, state: 'open', description: 'The lens is cracked' })
    expect((await req('GET', '/api/inventory/faults', undefined, volunteer)).status).toBe(403)
  })

  it('repaired brings the item back and sets its condition, unless something else holds it out', async () => {
    const s = await shelf()
    const itemId = await item(s)
    const first = ok(await report(itemId)).faultId
    const second = ok(await report(itemId)).faultId
    const held = ok(await close(first, { outcome: 'repaired', resolution: 'New lens fitted', condition: 'worn' }))
    expect(held).toEqual({ restored: false, stillOut: [{ reason: 'fault', id: second }] })
    expect(await itemState(itemId)).toMatchObject({ state: 'out-of-service', condition: 'worn' })
    expect(ok(await close(second, { outcome: 'repaired', resolution: 'Tightened', condition: 'good' }))).toEqual({ restored: true, stillOut: [] })
    expect(await itemState(itemId)).toMatchObject({ state: 'active', out_of_service_reason: null, condition: 'good' })
    expect(code(await close(second, { outcome: 'repaired', resolution: 'Again', condition: 'good' }))).toBe('inventory.fault.closed')
  })

  it('written off proposes a scrapped disposal and leaves the item out', async () => {
    const s = await shelf()
    const itemId = await item(s)
    await rows('UPDATE inventory_items SET replacement_value = 12500 WHERE id = ?', itemId)
    const faultId = ok(await report(itemId)).faultId
    ok(await close(faultId, { outcome: 'written-off', resolution: 'Beyond repair' }))
    expect(await faultOf(faultId)).toMatchObject({ state: 'written-off', resolution: 'Beyond repair', closed: 1 })
    expect(await rows('SELECT state, method, quantity, value_at_disposal, proposed_by FROM inventory_disposals WHERE item_id = ?', itemId)).toEqual([
      { state: 'proposed', method: 'scrapped', quantity: 1, value_at_disposal: 12500, proposed_by: lead.accountId },
    ])
    expect((await itemState(itemId)).state).toBe('out-of-service')
    expect(code(await req('POST', `/api/inventory/faults/${faultId}/reopen`))).toBe('inventory.fault.not-reopenable')
  })

  it('a reopened repair takes the item out again', async () => {
    const s = await shelf()
    const itemId = await item(s)
    const faultId = ok(await report(itemId)).faultId
    ok(await close(faultId, { outcome: 'repaired', resolution: 'Glued', condition: 'good' }))
    ok(await req('POST', `/api/inventory/faults/${faultId}/reopen`))
    expect(await faultOf(faultId)).toMatchObject({ state: 'open', closed: 0 })
    expect((await itemState(itemId)).state).toBe('out-of-service')
    expect((await events(itemId)).at(-2)).toEqual({ kind: 'fault-reported', reason: 'reopened' })
  })

  it('a lead marks a fault usable or unsafe, and the item follows (F1, F4)', async () => {
    const s = await shelf()
    const itemId = await item(s)
    const faultId = ok(await report(itemId)).faultId
    expect(ok(await req('POST', `/api/inventory/faults/${faultId}/unsafe`, { unsafe: false }))).toEqual({ restored: true, stillOut: [] })
    expect((await itemState(itemId)).state).toBe('active')
    ok(await req('POST', `/api/inventory/faults/${faultId}/unsafe`, { unsafe: true }))
    expect((await itemState(itemId)).state).toBe('out-of-service')
    expect((await req('POST', `/api/inventory/faults/${faultId}/unsafe`, { unsafe: false }, volunteer)).status).toBe(403)
  })

  it('the item page lists its faults and says who may report and repair', async () => {
    const s = await shelf()
    const itemId = await item(s)
    const faultId = ok(await report(itemId)).faultId
    const page = ok(await req('GET', `/api/inventory/items/${itemId}`, undefined, person(['inventory.item.view', 'inventory.fault.report'])))
    expect(page).toMatchObject({ reporting: true, managing: false })
    expect(page.faults.map((f: { id: string }) => f.id)).toEqual([faultId])
  })
})

describe('telling and keeping (part 5; R5)', () => {
  it('tells the department\'s leads once per report, saying whether it is out of service', async () => {
    const leadId = newId('acc')
    const roleId = newId('rol')
    const now = NOV_24 - 1000
    await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, \'Kit Lead\', \'self\', ?, ?)').bind(leadId, now, now).run()
    await env.DB.prepare('INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, \'Leads\', 0, 1, 0, \'none\', ?)').bind(roleId, `leads-${roleId.slice(-8)}`, now).run()
    await env.DB.prepare('INSERT INTO core_role_abilities (role_id, ability) VALUES (?, \'inventory.fault.manage\')').bind(roleId).run()
    await env.DB.prepare('INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, \'site\', ?, \'acc_testgranter\', ?)').bind(newId('gra'), leadId, roleId, now, now).run()
    holding.set(leadId, 'inventory.fault.manage')
    const faultId = ok(await report(await item(await shelf()))).faultId
    const tell = () => inContext(async () => {
      const unit = createUnit()
      await faultReported(unit.view() as UnitView, faultId, 'evt_one')
      await unit.commit()
    })
    await tell()
    await tell()
    const sent = await rows<{ payload: string }>('SELECT payload FROM core_notifications WHERE type_key = \'inventory.fault-reported\' AND account_id = ?', leadId)
    expect(sent.length).toBe(1)
    expect(JSON.parse(sent[0]!.payload)).toMatchObject({ safety: 'It is out of service until it is repaired.', fault: faultId })
  })

  it('redacts a fault\'s words when the person who reported it is erased, and only then (R12)', async () => {
    const itemId = await item(await shelf())
    const reporter = person(['inventory.fault.report'], { name: 'Sam Reporter' })
    const closer = person(['inventory.fault.manage'], { name: 'Cal Closer' })
    for (const p of [reporter, closer]) await rows('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'self\', ?)', p.accountId, p.name, NOV_24)
    const theirs = ok(await report(itemId, { description: 'Sam Reporter found the lens cracked' }, reporter)).faultId
    const other = ok(await report(itemId, { description: 'The cable is frayed' })).faultId
    ok(await req('POST', `/api/inventory/faults/${other}/close`, { outcome: 'repaired', resolution: 'Replaced the plug', condition: 'good' }, closer))
    ok(await close(theirs, { outcome: 'repaired', resolution: 'Told Sam it was fixed', condition: 'good' }))

    await inContext(() => eraseAccount(closer.accountId!))
    const words = async (id: string) => (await rows<{ description: string, resolution: string }>('SELECT description, resolution FROM inventory_faults WHERE id = ?', id))[0]!
    expect(await words(other)).toEqual({ description: 'The cable is frayed', resolution: 'Replaced the plug' })

    await inContext(() => eraseAccount(reporter.accountId!))
    expect(await words(theirs)).toEqual({ description: '[removed]', resolution: '[removed]' })
    expect(await faultOf(theirs)).toMatchObject({ state: 'repaired', closed: 1 })
  })

  it('erases a closed fault\'s words and photos once inventory.faults.keep-for has passed', async () => {
    const itemId = await item(await shelf())
    const faultId = ok(await report(itemId)).faultId
    ok(await close(faultId, { outcome: 'repaired', resolution: 'Fixed by the get-out crew', condition: 'good' }))
    const photo = newId('fil')
    await rows('INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, text_class, media_type, byte_size, sha256, access, state, created_at) VALUES (?, ?, \'inventory.fault\', ?, \'inventory.fault-photo\', \'internal\', \'image/png\', 1, \'x\', \'record\', \'ready\', ?)',
      photo, `files/${photo}`, faultId, NOV_24)
    setClock(NOV_24 + 3 * 365 * 86_400_000)
    await inContext(async () => {
      const unit = createUnit()
      await sweepRetention(unit.view() as UnitView)
      await unit.commit()
    })
    setClock(NOV_24)
    const [fault] = await rows<{ description: string, resolution: string }>('SELECT description, resolution FROM inventory_faults WHERE id = ?', faultId)
    expect(fault!.description).not.toBe('The lens is cracked')
    expect(fault!.resolution).not.toBe('Fixed by the get-out crew')
    expect((await rows<{ state: string }>('SELECT state FROM core_files WHERE id = ?', photo))[0]!.state).toBe('deleted')
  })
})
