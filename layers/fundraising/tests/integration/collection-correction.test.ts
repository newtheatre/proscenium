// Correcting a collection for another charity (SD8, FR-53): once handed over it is fixed, so only a
// fundraising manager puts a mistake right, giving a reason, and the change is audited.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import listGet from '../../server/api/fundraising/collections/index.get'
import listPost from '../../server/api/fundraising/collections/index.post'
import checkPost from '../../server/api/fundraising/collections/[id]/check.post'
import handOverPost from '../../server/api/fundraising/collections/[id]/hand-over.post'
import correctPost from '../../server/api/fundraising/collections/[id]/correct.post'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const handle = server({
  'GET /api/fundraising/collections': listGet,
  'POST /api/fundraising/collections': listPost,
  'POST /api/fundraising/collections/:id/check': checkPost,
  'POST /api/fundraising/collections/:id/hand-over': handOverPost,
  'POST /api/fundraising/collections/:id/correct': correctPost,
})
const first = person(['fundraising.collection.record'])
const second = person(['fundraising.collection.record'])
const manager = person(['fundraising.collection.correct'])

async function req<T = any>(method: string, path: string, body?: unknown, actor = first): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}
const fix = (over: Record<string, unknown> = {}) => ({ beneficiaryName: 'Nightline', collectedOn: '2026-11-27', handedOverOn: '2026-11-29', totalMinor: 12445, reason: 'miscounted', ...over })

async function heldCollection(): Promise<string> {
  const id = (await req('POST', '/api/fundraising/collections', { beneficiaryName: 'Nightline', collectedOn: '2026-11-27', performanceId: null, totalMinor: 12345 })).body.collectionId
  await req('POST', `/api/fundraising/collections/${id}/check`, { countedMinor: 12345 }, second)
  return id
}

beforeAll(async () => {
  setClock(NOV_29)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await commit(unit => changeSetting(unit, 'fundraising.collections.enabled', true))
})

describe('SD8: correcting a collection handed over', () => {
  it('is only for one handed over, and only for a fundraising manager', async () => {
    const id = await heldCollection()
    expect((await req('POST', `/api/fundraising/collections/${id}/correct`, fix(), manager)).body.code).toBe('fundraising.collection.not-handed-over')
    await req('POST', `/api/fundraising/collections/${id}/hand-over`, { handedOverOn: '2026-11-29' })
    expect((await req('POST', `/api/fundraising/collections/${id}/correct`, fix())).status).toBe(403)
    expect((await req('GET', '/api/fundraising/collections')).body.canCorrect).toBe(false)
  })

  it('puts the amount, charity and days right with a reason, and audits it', async () => {
    const id = await heldCollection()
    await req('POST', `/api/fundraising/collections/${id}/hand-over`, { handedOverOn: '2026-11-28' })
    expect((await req('POST', `/api/fundraising/collections/${id}/correct`, fix({ handedOverOn: '2026-11-26' }), manager)).body.code).toBe('fundraising.collection.hand-over-date')
    expect((await req('POST', `/api/fundraising/collections/${id}/correct`, fix({ totalMinor: 12345, handedOverOn: '2026-11-28' }), manager)).body.code).toBe('fundraising.collection.unchanged')
    expect((await req('POST', `/api/fundraising/collections/${id}/correct`, fix({ beneficiaryName: 'Samaritans', reason: 'wrong-charity' }), manager)).status).toBe(200)
    const listed = (await req('GET', '/api/fundraising/collections', undefined, manager)).body
    expect(listed.canCorrect).toBe(true)
    expect(listed.collections.find((c: { id: string }) => c.id === id)).toMatchObject({ beneficiaryName: 'Samaritans', totalMinor: 12445, handedOverOn: '2026-11-29', state: 'handed-over' })
    const audit = await rows<{ action: string, detail: string }>("SELECT action, detail FROM core_audit WHERE record_type = 'fundraising.collection' AND record_id = ? AND action = 'update'", id)
    expect(audit).toHaveLength(1)
    expect(JSON.parse(audit[0]!.detail)).toEqual({ reason: 'wrong-charity', fromMinor: 12345, toMinor: 12445 })
    expect(await rows('SELECT 1 FROM finance_entries')).toHaveLength(0)
  })
})
