// The audit log (Foundations part 5, Admin > Audit): every recorded change, newest first, with who,
// what and under what; one change with its causes and consequences; and the export. Reading it is audited.
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { sql } from 'drizzle-orm'
import { createUnit, newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import sell from '../../../../tests/fixtures/modules/seats/server/api/seats/[id]/sell.post'
import activity from '../../server/api/audit/activity.get'
import change from '../../server/api/audit/activity/[id].get'
import people from '../../server/api/audit/people.get'
import exportLog from '../../server/api/audit/export.get'
import { call, deliver, inContext, performance, person, rows, server } from '../../../../tests/integration/helpers'
import type { Activity } from '../../shared/activity'

const handle = server({
  'POST /api/seats/:id/sell': sell,
  'GET /api/audit/activity': activity,
  'GET /api/audit/activity/:id': change,
  'GET /api/audit/people': people,
  'GET /api/audit/export': exportLog,
})

const seller = person(['seats.orders.sell'])
const auditor = person(['core.audit.view'])
let performanceId = ''
let sold = ''
let queued = ''

const list = async (query = '', actor = auditor) => (await (await call(handle, 'GET', `/api/audit/activity${query}`, { actor })).json()) as { rows: Activity[], total: number }
const reads = async () => (await rows<{ n: number }>('SELECT count(*) AS n FROM core_audit WHERE ability = ? AND action = ?', 'core.audit.view', 'read'))[0]!.n

beforeAll(async () => {
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', ?, ?)', seller.accountId, 'Sam Seller', Date.now(), Date.now())
  performanceId = await performance()
  const response = await call(handle, 'POST', `/api/seats/${performanceId}/sell`, { actor: seller, body: { quantity: 1 }, headers: { 'idempotency-key': crypto.randomUUID() } })
  expect(response.status).toBe(200)
  sold = (await rows<{ unit_id: string }>('SELECT unit_id FROM core_audit WHERE record_id = ?', performanceId))[0]!.unit_id
  const committed = await inContext(async () => {
    const unit = createUnit()
    unit.add(sql`UPDATE seats_performances SET sold = sold WHERE id = 'sp_none'`)
    unit.enqueue('seats.wait-a-while', { deferTimes: 0, title: `Traced ${newId('sp')}` })
    return unit.commit()
  })
  queued = committed.unitId
  expect(new Set(await deliver())).toEqual(new Set(['done']))
})
afterEach(() => resetRateLimits())

describe('the audit log', () => {
  it('lists a person\'s change with who made it, what it did and what allowed it', async () => {
    const found = (await list()).rows.find(r => r.id === sold)
    expect(found).toMatchObject({
      who: { id: seller.accountId, name: 'Sam Seller' },
      sourceKind: 'route',
      source: 'POST /api/seats/:id/sell',
      moduleId: 'seats',
      ability: 'seats.orders.sell',
      allowedBy: 'role',
      writes: [{ table: 'seats_ledger', verbs: 'i' }, { table: 'seats_performances', verbs: 'u' }],
    })
    expect(found!.entries).toEqual([expect.objectContaining({ recordType: 'seats.performance', recordId: performanceId })])
  })

  it('is newest first', async () => {
    const { rows: found } = await list()
    expect(found.map(r => r.at)).toEqual([...found.map(r => r.at)].sort((a, b) => b - a))
  })

  it('filters by person, and keeps background work apart', async () => {
    expect((await list(`?person=${seller.accountId}`)).rows.map(r => r.id)).toEqual([sold])
    const background = (await list('?view=background')).rows
    expect(background.length).toBeGreaterThan(0)
    expect(background.every(r => ['job', 'listener', 'task'].includes(r.sourceKind))).toBe(true)
    expect((await list('?view=people')).rows.every(r => r.sourceKind === 'route')).toBe(true)
  })

  it('finds a change by its route or ability', async () => {
    expect((await list('?q=orders.sell')).rows.map(r => r.id)).toContain(sold)
    expect((await list('?q=wait-a-while')).rows.map(r => r.id)).not.toContain(sold)
  })

  it('is closed to anyone without core.audit.view', async () => {
    expect((await call(handle, 'GET', '/api/audit/activity', { actor: seller })).status).toBe(403)
    expect((await call(handle, 'GET', `/api/audit/activity/${sold}`, { actor: seller })).status).toBe(403)
  })

  it('records each reading of the log in the audit trail', async () => {
    const before = await reads()
    await list()
    expect(await reads()).toBe(before + 1)
  })
})

describe('one change', () => {
  it('shows the background work a change caused, and the change that caused it', async () => {
    const job = (await rows<{ id: string }>('SELECT id FROM core_audit_units WHERE origin_unit_id = ?', queued))[0]!.id
    const cause = (await (await call(handle, 'GET', `/api/audit/activity/${queued}`, { actor: auditor })).json()) as { change: Activity, causes: Activity[], caused: Activity[] }
    expect(cause.change.id).toBe(queued)
    expect(cause.caused.map(c => c.id)).toEqual([job])
    const effect = (await (await call(handle, 'GET', `/api/audit/activity/${job}`, { actor: auditor })).json()) as { change: Activity, causes: Activity[] }
    expect(effect.change).toMatchObject({ sourceKind: 'job', source: 'seats.wait-a-while', originId: queued })
    expect(effect.causes.map(c => c.id)).toEqual([queued])
  })

  it('says when there is no such change', async () => {
    expect((await call(handle, 'GET', `/api/audit/activity/${newId('unt')}`, { actor: auditor })).status).toBe(404)
  })
})

describe('the person filter', () => {
  it('names the people it is given', async () => {
    const answer = (await (await call(handle, 'GET', `/api/audit/people?ids=${seller.accountId}`, { actor: auditor })).json()) as { rows: { value: string, label: string }[] }
    expect(answer.rows).toEqual([{ value: seller.accountId, label: 'Sam Seller' }])
  })
})

describe('the export', () => {
  it('gives the rows the address selects as CSV, one line for each entry', async () => {
    const response = await call(handle, 'GET', `/api/audit/export?person=${seller.accountId}&allowed=role&format=csv`, { actor: person(['audit.log.export']) })
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toMatch(/text\/csv/)
    const lines = (await response.text()).trim().split('\r\n')
    expect(lines[0]).toBe('When (UTC),Change,Who,Actor kind,Done by,Source,Module,Ability,Allowed by,Action,Record type,Record,Tables written,Caused by')
    expect(lines).toHaveLength(2)
    expect(lines[1]).toContain(`${sold},Sam Seller,person,route,POST /api/seats/:id/sell,seats,seats.orders.sell,role`)
    expect(lines[1]).toContain(`seats.performance,${performanceId},seats_ledger:i seats_performances:u`)
  })

  it('asks for a fresh sign-in, although it only reads', async () => {
    const stale = person(['audit.log.export'], { reassertedAt: Date.now() - 24 * 60 * 60 * 1000 })
    const response = await call(handle, 'GET', '/api/audit/export', { actor: stale })
    expect(response.status).toBe(403)
    expect(((await response.json()) as { code: string }).code).toBe('core.access.not-fresh')
  })

  it('needs audit.log.export', async () => {
    expect((await call(handle, 'GET', '/api/audit/export', { actor: auditor })).status).toBe(403)
  })
})
