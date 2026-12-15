// EL-20 (rule R3): an official lets in someone the electorate misses, or strikes someone off, with a
// reason, until voting closes and never once they have voted; the log keeps numbers only.
import { beforeEach, describe, expect, it } from 'vitest'
import { newId, nowMs } from '#kit'
import { rows, server } from '../../../../tests/integration/helpers'
import registerPost from '../../server/api/elections/[id]/register.post'
import registerGet from '../../server/api/elections/[id]/register.get'
import { at, cast, DAY, member, req, someone, useStage, voting } from './stage'
import type { Actor } from './stage'

useStage()

const extra = server({ 'POST /api/elections/:id/register': registerPost, 'GET /api/elections/:id/register': registerGet })
async function call<T = any>(method: string, path: string, actor: Actor, body?: object): Promise<{ status: number, body: T }> {
  const headers = { 'content-type': 'application/json', 'host': 'test', 'idempotency-key': newId('idem'), 'x-test-actor': JSON.stringify({ ...actor, reassertedAt: nowMs() }) }
  const r = await extra(new Request(`https://test${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined }))
  return { status: r.status, body: await r.json() as T }
}

let id: string
const change = (who: Actor, body: { change: 'add' | 'strike', reason: string }, actor = cast.officer) => call('POST', `/api/elections/${id}/register`, actor, { accountId: who.accountId, ...body })
const paper = (who: Actor) => req('GET', `/api/elections/${id}/paper`, undefined, who)

beforeEach(async () => {
  id = (await voting([{ body: { kind: 'motion', title: 'Constitution', motionText: 'That the constitution be amended.' } }])).id
})

describe('the register (EL-20)', () => {
  it('strikes off a member and lets in someone the electorate misses, each with a reason', async () => {
    const struck = await member('Struck off')
    const missed = await someone('Missed by the list')
    expect((await paper(missed)).body.code).toBe('elections.not-entitled')
    expect((await change(missed, { change: 'add', reason: 'membership-missed' })).status).toBe(200)
    expect((await paper(missed)).status).toBe(200)
    expect((await change(missed, { change: 'add', reason: 'membership-missed' })).body.code).toBe('elections.register.already-added')
    expect((await change(await member('Already in'), { change: 'add', reason: 'other' })).body.code).toBe('elections.register.already-entitled')

    expect((await change(struck, { change: 'strike', reason: 'not-entitled' })).status).toBe(200)
    expect((await paper(struck)).body).toMatchObject({ code: 'elections.not-entitled', reason: expect.stringContaining('struck you off') })
    expect((await change(struck, { change: 'strike', reason: 'not-entitled' })).body.code).toBe('elections.register.already-struck')
    expect((await change(struck, { change: 'add', reason: 'other' })).status).toBe(200)
    expect((await paper(struck)).status).toBe(200)

    expect((await call('GET', `/api/elections/${id}/register`, cast.officer)).body).toEqual({ added: 2, struck: 0 })
    const log = await rows<{ action: string, figures: string }>('SELECT action, figures FROM elections_log WHERE election_id = ? AND action LIKE \'voter-%\' ORDER BY created_at, action', id)
    expect(log.map(l => l.action).sort()).toEqual(['voter-added', 'voter-added', 'voter-struck-off'])
    expect(log.every(l => l.figures === '{}')).toBe(true)
    expect(await rows('SELECT detail FROM core_audit WHERE record_id = ? AND subject_account_id = ?', id, missed.accountId)).toHaveLength(1)
  })

  it('refuses once the person has voted, once voting has closed, and to anyone but an official', async () => {
    const voted = await member('Voted already')
    await req('POST', `/api/elections/${id}/vote`, { ballots: [] }, voted)
    expect((await change(voted, { change: 'strike', reason: 'duplicate-account' })).body.code).toBe('elections.register.voted')
    expect((await change(await someone('Someone'), { change: 'add', reason: 'other' }, await member('Not an official'))).status).toBe(403)
    expect((await change(await someone('Someone else'), { change: 'add', reason: 'shrug' })).status).toBe(422)
    at(18 * DAY + 1000)
    expect((await change(await someone('Too late'), { change: 'add', reason: 'membership-missed' })).body.code).toBe('elections.register.closed')
  })
})
