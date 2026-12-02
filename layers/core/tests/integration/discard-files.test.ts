// A module discards the files of a set of owners in one statement, through Core's files service,
// rather than writing core_files itself (lane A fundraising review, finding 16).
import { afterEach, describe, expect, it } from 'vitest'
import { createUnit } from '#kit'
import { discardFiles, type DiscardFiles } from '../../server/files/service'
import { env, inContext, rows } from '../../../../tests/integration/helpers'

const HOUR = 3_600_000
const file = (id: string, owner: string, options: { slot?: string, state?: string, attached?: boolean, age?: number } = {}) =>
  env.DB.prepare("INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, text_class, media_type, byte_size, sha256, access, state, attached_at, created_at) VALUES (?, ?, 'test.owner', ?, ?, 'personal', 'application/pdf', 3, 'x', 'record', ?, ?, ?)")
    .bind(id, `files/${id}`, owner, options.slot ?? 'test.slot', options.state ?? 'ready', options.attached === false ? null : Date.now(), Date.now() - (options.age ?? 0))

async function discard(files: Omit<DiscardFiles, 'ownerType'>): Promise<Record<string, string>> {
  await inContext(async () => {
    const unit = createUnit()
    discardFiles(unit.view(), { ownerType: 'test.owner', ...files })
    await unit.commit()
  })
  const left = await rows<{ id: string, state: string, gone: number }>('SELECT id, state, purge_after <= deleted_at AS gone FROM core_files ORDER BY id')
  return Object.fromEntries(left.map(r => [r.id, r.state === 'deleted' ? (r.gone ? 'discarded' : 'set-aside') : r.state]))
}

afterEach(async () => {
  await env.DB.prepare('DELETE FROM core_files').run()
})

describe('discarding files set-wise', () => {
  it('discards every live file of the owners a subquery selects, at once, leaving other owners and types alone', async () => {
    await env.DB.batch([file('f1', 'a'), file('f2', 'a', { state: 'pending' }), file('f3', 'b', { state: 'rejected' }), file('f4', 'c'),
      env.DB.prepare("INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, text_class, media_type, byte_size, sha256, access, state, created_at) VALUES ('f5', 'files/f5', 'other.owner', 'a', 'test.slot', 'personal', 'application/pdf', 3, 'x', 'record', 'ready', 0)")])
    expect(await discard({ owners: { sql: 'SELECT value FROM json_each(?1)', params: ['["a","b"]'] } }))
      .toEqual({ f1: 'discarded', f2: 'discarded', f3: 'discarded', f4: 'ready', f5: 'ready' })
  })

  it('narrows to a slot and to one file, so a guard can follow it', async () => {
    await env.DB.batch([file('f1', 'a'), file('f2', 'a', { slot: 'test.other' }), file('f3', 'a')])
    expect(await discard({ owners: { sql: '?1', params: ['a'] }, slot: 'test.slot', id: 'f3' })).toEqual({ f1: 'ready', f2: 'ready', f3: 'discarded' })
    await expect(inContext(async () => {
      const unit = createUnit()
      discardFiles(unit.view(), { ownerType: 'test.owner', owners: { sql: '?1', params: ['a'] }, id: 'f3' }).expect(1, { code: 'test.changed', reason: 'Gone already.' })
      await unit.commit()
    })).rejects.toMatchObject({ code: 'test.changed' })
  })

  it('takes uploads never attached and older than a time, of owners a subquery does not select', async () => {
    await env.DB.batch([file('f1', 'kept', { attached: false, age: 2 * HOUR }), file('f2', 'orphan', { attached: false, age: 2 * HOUR }),
      file('f3', 'orphan', { attached: false }), file('f4', 'orphan', { age: 2 * HOUR })])
    expect(await discard({ owners: { sql: "SELECT 'kept'", except: true }, unattachedBefore: Date.now() - HOUR }))
      .toEqual({ f1: 'ready', f2: 'discarded', f3: 'ready', f4: 'ready' })
  })
})
