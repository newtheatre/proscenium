// Disposals (INV-38, INV-39; D1 to D5, C4): a lead proposes, a second person approves, and done
// tidies up: the item leaves its container, its promises and its inspections. Part of a counted
// item may go, and a cheap one may go on one say-so when the theatre allows.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import proposeRoute from '../../server/api/inventory/items/[id]/disposals.post'
import listRoute from '../../server/api/inventory/disposals/index.get'
import decideRoute from '../../server/api/inventory/disposals/[id]/decide.post'
import doneRoute from '../../server/api/inventory/disposals/[id]/done.post'
import readItem from '../../server/api/inventory/items/[id]/index.get'
import { item, ready, request, shelf } from './stage'

const app = server({
  'POST /api/inventory/items/:id/disposals': proposeRoute,
  'GET /api/inventory/disposals': listRoute,
  'POST /api/inventory/disposals/:id/decide': decideRoute,
  'POST /api/inventory/disposals/:id/done': doneRoute,
  'GET /api/inventory/items/:id': readItem,
})

const lead = person(['inventory.item.edit', 'inventory.disposal.approve'])
const manager = person(['inventory.item.view', 'inventory.disposal.approve'])

async function req<T = any>(method: string, path: string, body?: unknown, actor = lead): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const code = (r: { body: any }) => r.body?.code ?? r.body?.data?.code
const ok = (r: { status: number, body: any }) => {
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body
}
const propose = (itemId: string, body: Record<string, unknown> = {}) => req('POST', `/api/inventory/items/${itemId}/disposals`, { method: 'donated', recipient: 'Leamington Youth Theatre', ...body })
const decide = (id: string, decision: string, actor = manager) => req('POST', `/api/inventory/disposals/${id}/decide`, { decision }, actor)
const done = (id: string, actor = lead) => req('POST', `/api/inventory/disposals/${id}/done`, {}, actor)
const itemOf = async (id: string) => (await rows<{ state: string, quantity: number, container_id: string | null }>('SELECT state, quantity, container_id FROM inventory_items WHERE id = ?', id))[0]!
const setApproveAbove = (pence: number) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit.view(), 'inventory.disposals.approve-above', pence, { reason: 'test' })
  await unit.commit()
})

beforeAll(async () => {
  await ready()
})
afterAll(() => setClock(undefined))

describe('proposing (INV-38; D1, D5)', () => {
  it('refuses what cannot be right, and a second open proposal', async () => {
    const s = await shelf()
    const lamp = await item(s)
    expect(code(await propose(lamp, { method: 'returned-to-owner' }))).toBe('inventory.disposal.not-hired')
    expect(code(await propose(lamp, { method: 'scrapped', policeReference: 'WM-123' }))).toBe('inventory.disposal.police-reference')
    expect(code(await propose(lamp, { quantity: 2 }))).toBe('inventory.disposal.quantity')
    ok(await propose(lamp))
    expect(code(await propose(lamp))).toBe('inventory.disposal.exists')
    expect((await req('POST', `/api/inventory/items/${lamp}/disposals`, { method: 'scrapped' }, manager)).status).toBe(403)
  })

  it('keeps the recipient only where one goes (D5)', async () => {
    const s = await shelf()
    const lamp = await item(s)
    const { disposalId } = ok(await propose(lamp, { method: 'scrapped', recipient: 'Someone' }))
    expect((await rows('SELECT recipient FROM inventory_disposals WHERE id = ?', disposalId))[0]).toEqual({ recipient: null })
  })
})

describe('deciding (D2)', () => {
  it('nobody approves their own proposal; someone else approves or declines', async () => {
    const s = await shelf()
    const lamp = await item(s)
    const { disposalId } = ok(await propose(lamp))
    expect(code(await decide(disposalId, 'approved', lead))).toBe('core.access.own-record')
    expect(code(await done(disposalId))).toBe('inventory.disposal.needs-approval')
    const list = ok(await req('GET', '/api/inventory/disposals', undefined, manager))
    expect(list.disposals.map((d: { id: string }) => d.id)).toContain(disposalId)
    ok(await decide(disposalId, 'declined'))
    expect(code(await decide(disposalId, 'approved'))).toBe('inventory.disposal.state-changed')
    ok(await propose(lamp))
  })

  it('a proposal worth no more than approve-above may be done on one say-so', async () => {
    const s = await shelf()
    const [cheap, dear] = [await item(s), await item(s)]
    await rows('UPDATE inventory_items SET replacement_value = CASE id WHEN ? THEN 2000 ELSE 90000 END WHERE id IN (?, ?)', cheap, cheap, dear)
    await setApproveAbove(5000)
    const a = ok(await propose(cheap, { method: 'scrapped' })).disposalId
    const b = ok(await propose(dear, { method: 'scrapped' })).disposalId
    const page = ok(await req('GET', `/api/inventory/items/${cheap}`))
    expect(page.disposal).toMatchObject({ id: a, canFinish: true, canDecide: false, mine: true })
    ok(await done(a))
    expect((await itemOf(cheap)).state).toBe('disposed')
    expect(code(await done(b))).toBe('inventory.disposal.needs-approval')
    await setApproveAbove(0)
  })
})

describe('done (INV-39; D3, D4)', () => {
  it('disposes of the item, takes it out of its container, cancels its promises and stops its inspections', async () => {
    const s = await shelf()
    const box = await item(s)
    const lamp = await item(s, { containerId: box })
    const inside = await item(s, { containerId: lamp })
    const kindId = newId('kik')
    await rows('INSERT INTO inventory_inspection_kinds (id, name, interval_days, created_at, updated_at) VALUES (?, \'PAT\', 365, 0, 0)', kindId)
    await rows('INSERT INTO inventory_inspection_dues (item_id, kind_id, source, next_due_on) VALUES (?, ?, \'category\', \'2027-01-01\')', lamp, kindId)
    const loan = await request(s, 3, 5, [{ itemId: lamp }])
    await rows('UPDATE inventory_loan_lines SET state = \'promised\' WHERE loan_id = ?', loan.id)
    const { disposalId } = ok(await propose(lamp))
    ok(await decide(disposalId, 'approved'))
    expect(code(await done(disposalId, person(['inventory.item.view'])))).toBe('inventory.disposal.needs-approval')
    ok(await done(disposalId, manager))
    expect(await itemOf(lamp)).toMatchObject({ state: 'disposed', container_id: null })
    expect((await itemOf(inside)).container_id).toBeNull()
    expect(await rows('SELECT state FROM inventory_loan_lines WHERE loan_id = ?', loan.id)).toEqual([{ state: 'cancelled' }])
    expect(await rows('SELECT applies, next_due_on FROM inventory_inspection_dues WHERE item_id = ?', lamp)).toEqual([{ applies: 0, next_due_on: null }])
    expect((await rows('SELECT kind, reason FROM inventory_item_events WHERE item_id = ? ORDER BY at, rowid', lamp)).at(-1)).toEqual({ kind: 'disposed', reason: 'donated' })
    expect((await rows('SELECT count(*) AS n FROM core_events WHERE name = \'inventory.disposal.done\' AND record_id = ?', disposalId))[0]).toEqual({ n: 1 })
    expect(code(await done(disposalId, manager))).toBe('inventory.disposal.state-changed')
  })

  it('part of a counted item lowers its quantity, and all of it disposes of it', async () => {
    const s = await shelf()
    const chairs = await item(s, { quantity: 10 })
    const first = ok(await propose(chairs, { quantity: 4, method: 'sold', recipient: 'Private sale' })).disposalId
    ok(await decide(first, 'approved'))
    ok(await done(first))
    expect(await itemOf(chairs)).toMatchObject({ state: 'active', quantity: 6 })
    const rest = ok(await propose(chairs, { quantity: 6, method: 'recycled' })).disposalId
    ok(await decide(rest, 'approved'))
    ok(await done(rest))
    expect(await itemOf(chairs)).toMatchObject({ state: 'disposed', quantity: 0 })
  })

  it('lets part of counted stock go while some is lent, only if what is left covers the most held at once (lane B\'s review, I3)', async () => {
    const s = await shelf()
    const chairs = await item(s, { quantity: 10 })
    const first = await request(s, 3, 5, [{ itemId: chairs, quantity: 4 }])
    const second = await request(s, 4, 6, [{ itemId: chairs, quantity: 4 }])
    const out = await request(s, 10, 12, [{ itemId: chairs, quantity: 1 }])
    await rows('UPDATE inventory_loan_lines SET state = \'promised\' WHERE loan_id IN (?, ?)', first.id, second.id)
    await rows('UPDATE inventory_loan_lines SET state = \'out\' WHERE loan_id = ?', out.id)
    const three = ok(await propose(chairs, { quantity: 3, method: 'recycled' })).disposalId
    ok(await decide(three, 'approved'))
    const refused = await done(three)
    expect(code(refused)).toBe('inventory.item.below-held')
    expect(refused.body.detail?.loanIds ?? refused.body.data?.detail?.loanIds).toBe([first.id, second.id].sort().join(','))
    await rows('UPDATE inventory_disposals SET state = \'declined\' WHERE id = ?', three)
    const two = ok(await propose(chairs, { quantity: 2, method: 'recycled' })).disposalId
    ok(await decide(two, 'approved'))
    ok(await done(two))
    expect(await itemOf(chairs)).toMatchObject({ state: 'active', quantity: 8 })
  })

  it('a part done first cuts another open disposal to what is left, so it can still be done (IN-W1)', async () => {
    const s = await shelf()
    const chairs = await item(s, { quantity: 10 })
    await rows('UPDATE inventory_items SET replacement_value = 1000 WHERE id = ?', chairs)
    const scrap = ok(await propose(chairs, { quantity: 10, method: 'recycled' })).disposalId
    const loss = newId('kdis')
    await rows('INSERT INTO inventory_disposals (id, item_id, quantity, state, method, value_at_disposal, proposed_by, created_at, updated_at) VALUES (?, ?, 4, \'proposed\', \'lost\', 400, ?, 0, 0)', loss, chairs, lead.accountId)
    ok(await decide(loss, 'approved'))
    ok(await done(loss))
    expect(await itemOf(chairs)).toMatchObject({ state: 'active', quantity: 6 })
    expect(await rows('SELECT quantity, value_at_disposal AS value, state FROM inventory_disposals WHERE id = ?', scrap)).toEqual([{ quantity: 6, value: 600, state: 'proposed' }])
    ok(await decide(scrap, 'approved'))
    ok(await done(scrap))
    expect(await itemOf(chairs)).toMatchObject({ state: 'disposed', quantity: 0 })
  })

  it('refuses while the item is out on a loan', async () => {
    const s = await shelf()
    const lamp = await item(s)
    const loan = await request(s, 3, 5, [{ itemId: lamp }])
    await rows('UPDATE inventory_loan_lines SET state = \'out\' WHERE loan_id = ?', loan.id)
    const { disposalId } = ok(await propose(lamp, { method: 'stolen', policeReference: 'WM-99' }))
    ok(await decide(disposalId, 'approved'))
    expect(code(await done(disposalId))).toBe('inventory.item.in-use')
  })
})
