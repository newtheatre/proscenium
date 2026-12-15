// Collections for another charity (FR-53, SD8): only while switched on; two different counters whose
// totals agree; held until handed over, which fixes it; a health check for one held too long; never
// in the ledger or the theatre's donations.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import held from '../../server/contributions/core.health-check/collections-held'
import listGet from '../../server/api/fundraising/collections/index.get'
import listPost from '../../server/api/fundraising/collections/index.post'
import checkPost from '../../server/api/fundraising/collections/[id]/check.post'
import handOverPost from '../../server/api/fundraising/collections/[id]/hand-over.post'
import oneDelete from '../../server/api/fundraising/collections/[id]/index.delete'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const handle = server({
  'GET /api/fundraising/collections': listGet,
  'POST /api/fundraising/collections': listPost,
  'POST /api/fundraising/collections/:id/check': checkPost,
  'POST /api/fundraising/collections/:id/hand-over': handOverPost,
  'DELETE /api/fundraising/collections/:id': oneDelete,
})
const first = person(['fundraising.collection.record'])
const second = person(['fundraising.collection.record'])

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
const health = () => inContext(() => held.check())
const bucket = (over: Record<string, unknown> = {}) => ({ beneficiaryName: 'Nightline', collectedOn: '2026-11-28', performanceId: null, totalMinor: 12345, ...over })

beforeAll(async () => {
  setClock(NOV_29)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
})

describe('FR-53: collections for another charity', () => {
  it('is refused while switched off', async () => {
    expect((await req('POST', '/api/fundraising/collections', bucket())).body.code).toBe('fundraising.collection.off')
    expect((await req('GET', '/api/fundraising/collections')).body).toMatchObject({ enabled: false, collections: [] })
    await commit(unit => changeSetting(unit, 'fundraising.collections.enabled', true))
  })

  it('needs a second counter whose total agrees, then a hand-over that fixes it', async () => {
    expect((await req('POST', '/api/fundraising/collections', bucket({ collectedOn: '2026-11-30' }))).body.code).toBe('fundraising.collection.future')
    const id = (await req('POST', '/api/fundraising/collections', bucket())).body.collectionId
    expect((await req('POST', `/api/fundraising/collections/${id}/hand-over`, { handedOverOn: '2026-11-29' })).body.code).toBe('fundraising.collection.not-held')
    expect((await req('POST', `/api/fundraising/collections/${id}/check`, { countedMinor: 12345 })).body.code).toBe('fundraising.collection.same-counter')
    const differ = await req('POST', `/api/fundraising/collections/${id}/check`, { countedMinor: 12340 }, second)
    expect(differ.body).toMatchObject({ code: 'fundraising.collection.counts-differ', detail: { recorded: '£123.45', counted: '£123.40' } })
    expect((await req('POST', `/api/fundraising/collections/${id}/check`, { countedMinor: 12345 }, second)).status).toBe(200)
    expect((await req('DELETE', `/api/fundraising/collections/${id}`, {})).body.code).toBe('fundraising.collection.checked')
    expect((await req('POST', `/api/fundraising/collections/${id}/hand-over`, { handedOverOn: '2026-11-27' })).body.code).toBe('fundraising.collection.hand-over-date')
    expect((await req('POST', `/api/fundraising/collections/${id}/hand-over`, { handedOverOn: '2026-11-29' })).status).toBe(200)
    expect((await req('POST', `/api/fundraising/collections/${id}/hand-over`, { handedOverOn: '2026-11-29' })).body.code).toBe('fundraising.collection.not-held')
    const listed = (await req('GET', '/api/fundraising/collections')).body.collections.find((c: { id: string }) => c.id === id)
    expect(listed).toMatchObject({ state: 'handed-over', handedOverOn: '2026-11-29', countedBy: first.accountId, checkedBy: second.accountId })
    expect(await rows("SELECT 1 FROM core_audit WHERE record_type = 'fundraising.collection' AND record_id = ?", id)).toHaveLength(3)
    expect(await rows('SELECT 1 FROM fundraising_donations')).toHaveLength(0)
    expect(await rows('SELECT 1 FROM finance_entries')).toHaveLength(0)
  })

  it('removes a count before it is checked', async () => {
    const id = (await req('POST', '/api/fundraising/collections', bucket({ beneficiaryName: 'Shelter' }))).body.collectionId
    expect((await req('DELETE', `/api/fundraising/collections/${id}`, {})).status).toBe(200)
    expect(await rows('SELECT 1 FROM fundraising_collections WHERE id = ?', id)).toHaveLength(0)
  })

  it('warns in the health check when one is held past the notice', async () => {
    const id = (await req('POST', '/api/fundraising/collections', bucket({ beneficiaryName: 'Oxfam', collectedOn: '2026-10-30' }))).body.collectionId
    await req('POST', `/api/fundraising/collections/${id}/check`, { countedMinor: 12345 }, second)
    expect(await health()).toMatchObject({ state: 'ok' })
    setClock(Date.UTC(2026, 10, 29, 12) + 86_400_000)
    expect(await health()).toMatchObject({ state: 'warning', sentence: expect.stringContaining('30 October 2026') })
    setClock(NOV_29)
  })
})
