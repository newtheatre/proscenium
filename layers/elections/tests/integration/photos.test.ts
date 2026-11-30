// EL-15 (N8): a nominee adds a photo to their nomination while nominations are open; core checks it,
// one photo per nomination, seen by the nominee and officials, and by the signed-in once the
// nomination is valid and nominations have closed. Erasure removes it at once.
import { beforeEach, describe, expect, it } from 'vitest'
import { createUnit, newId, nowMs } from '#kit'
import { runJob } from '#kit/jobs'
import { inContext, rows, sent, server } from '../../../../tests/integration/helpers'
import filesGet from '../../../core/server/routes/files/[id].get'
import photoPost from '../../server/api/elections/nominations/[id]/photo.post'
import photoDelete from '../../server/api/elections/nominations/[id]/photo.delete'
import candidatesGet from '../../server/api/elections/[id]/candidates.get'
import erasePhotos from '../../server/contributions/core.erasure-handler/photos'
import { at, cast, DAY, member, NOW, req, run, useStage } from './stage'
import type { Actor } from './stage'

useStage()

const extra = server({ 'POST /api/elections/nominations/:id/photo': photoPost, 'DELETE /api/elections/nominations/:id/photo': photoDelete, 'GET /files/:id': filesGet, 'GET /api/elections/:id/candidates': candidatesGet })
const headers = (actor: Actor) => ({ 'host': 'test', 'idempotency-key': newId('idem'), 'x-test-actor': JSON.stringify({ ...actor, reassertedAt: nowMs() }) })
async function upload(nomination: string, actor: Actor): Promise<{ status: number, body: any }> {
  const r = await extra(new Request(`https://test/api/elections/nominations/${nomination}/photo?name=me.png`, { method: 'POST', headers: { ...headers(actor), 'content-type': 'image/png' }, body: png() }))
  return { status: r.status, body: await r.json() }
}
const seen = async (file: string, actor: Actor) => (await extra(new Request(`https://test/files/${file}`, { headers: headers(actor) }))).status
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
function png(): Uint8Array {
  const chunk = (type: string, data: number[]) => [...u32(data.length), ...[...type].map(c => c.charCodeAt(0)), ...data, 0, 0, 0, 0]
  return new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, ...chunk('IHDR', [...u32(400), ...u32(400), 8, 6, 0, 0, 0]), ...chunk('IDAT', [1, 2, 3]), ...chunk('IEND', [])])
}
async function checked(): Promise<void> {
  for (const message of sent.splice(0)) await inContext(() => runJob(message.jobId), { kind: 'job' } as never)
}
async function nominating(): Promise<{ id: string, contest: string }> {
  at(0)
  const id = (await req('POST', '/api/elections', { title: 'Committee', nominationsOpenAt: NOW + 8 * DAY, nominationsCloseAt: NOW + 15 * DAY, votingOpensAt: NOW + 16 * DAY, votingClosesAt: NOW + 18 * DAY })).body.id as string
  const contest = (await req('POST', `/api/elections/${id}/contests`, { candidateRefs: [], kind: 'seats', title: 'Chair', method: 'plurality' })).body.id as string
  await req('POST', `/api/elections/${id}/officials`, { accountId: cast.officer.accountId, role: 'returning-officer' })
  await req('POST', `/api/elections/${id}/publish`, {}, cast.officer)
  at(8 * DAY + 60_000)
  await run()
  return { id, contest }
}

beforeEach(() => {
  sent.length = 0
})

describe('a candidate photo (EL-15)', () => {
  it('is checked, replaced by a second, and seen by everyone signed in only once valid and nominations have closed', async () => {
    const { id, contest } = await nominating()
    const nominee = await member('Photogenic')
    const other = await member('Curious member')
    const nomination = (await req('POST', `/api/elections/contests/${contest}/nominations`, { ballotName: 'Pat' }, nominee)).body.id as string
    expect((await upload(nomination, other)).status).toBe(404)
    const first = await upload(nomination, nominee)
    expect(first.body).toEqual({ id: expect.any(String), state: 'pending' })
    await checked()
    const second = (await upload(nomination, nominee)).body.id as string
    await checked()
    expect(await rows('SELECT id, state FROM core_files WHERE owner_type = \'elections.nomination\' AND owner_id = ? ORDER BY created_at, id', nomination))
      .toEqual(expect.arrayContaining([{ id: first.body.id, state: 'deleted' }, { id: second, state: 'ready' }]))
    expect(await seen(second, nominee)).toBe(200)
    expect(await seen(second, cast.manager)).toBe(200)
    expect(await seen(second, other)).toBe(404)
    await req('POST', `/api/elections/nominations/${nomination}/decide`, { decision: 'valid' }, cast.officer)
    expect(await seen(second, other)).toBe(404)
    at(15 * DAY + 60_000)
    await run()
    expect(await seen(second, other)).toBe(200)
    const page = await (await extra(new Request(`https://test/api/elections/${id}/candidates`, { headers: headers(other) }))).json() as any
    expect(page.contests[0].candidates[0]).toMatchObject({ ballotName: 'Pat', photo: `/files/${second}` })
    expect((await upload(nomination, nominee)).body.code).toBe('elections.nomination.closed')
  })

  it('can be removed by the nominee, and goes at once when the nominee is erased', async () => {
    const { contest } = await nominating()
    const nominee = await member('Camera shy')
    const nomination = (await req('POST', `/api/elections/contests/${contest}/nominations`, { ballotName: 'Sam' }, nominee)).body.id as string
    const photo = (await upload(nomination, nominee)).body.id as string
    await checked()
    const removed = await extra(new Request(`https://test/api/elections/nominations/${nomination}/photo`, { method: 'DELETE', headers: { ...headers(nominee), 'content-type': 'application/json' }, body: '{}' }))
    expect(removed.status).toBe(200)
    expect(await rows('SELECT state FROM core_files WHERE id = ?', photo)).toEqual([{ state: 'deleted' }])
    const again = (await upload(nomination, nominee)).body.id as string
    await checked()
    await inContext(async () => {
      const unit = createUnit()
      await erasePhotos.erase(unit.view(), { accountId: nominee.accountId!, emails: [] })
      await unit.commit()
    })
    expect(await rows<{ state: string, purge_after: number }>('SELECT state FROM core_files WHERE id = ?', again)).toEqual([{ state: 'deleted' }])
  })
})
