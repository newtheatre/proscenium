// EL-34: a person sees the elections open to them and where they have voted, never how; officials'
// home cards count the nominations and results that wait on them.
import { describe, expect, it } from 'vitest'
import { newId, nowMs } from '#kit'
import { inContext, server } from '../../../../tests/integration/helpers'
import meGet from '../../server/api/elections/me/index.get'
import mine from '../../server/contributions/core.count/mine'
import openForMe from '../../server/contributions/core.count/open-for-me'
import nominationsWaiting from '../../server/contributions/core.count/nominations-waiting'
import readyToDeclare from '../../server/contributions/core.count/ready-to-declare'
import { at, cast, DAY, member, NOW, req, run, someone, useStage, voting } from './stage'
import type { Actor } from './stage'

useStage()

const extra = server({ 'GET /api/elections/me': meGet })
async function me(actor: Actor) {
  const headers = { 'host': 'test', 'x-test-actor': JSON.stringify({ ...actor, reassertedAt: nowMs() }), 'idempotency-key': newId('idem') }
  return (await extra(new Request('https://test/api/elections/me', { headers }))).json() as Promise<any>
}
const count = (c: { value: (actor: Actor) => Promise<number> }, actor: Actor) => inContext(() => c.value({ ...actor, kind: 'person' } as Actor))

describe('my elections (EL-34)', () => {
  it('lists what is open to the person and where they voted, and counts the votes waiting', async () => {
    const voter = await member('Has voted')
    const waiting = await member('Yet to vote')
    const outsider = await someone('Not a member')
    const e = await voting([{ body: { kind: 'motion', title: 'Constitution', motionText: 'That the constitution be amended.' } }])
    await req('POST', `/api/elections/${e.id}/vote`, { ballots: [{ contestId: e.contests[0], choices: ['yes'] }] }, voter)

    const mineNow = await me(voter)
    expect(mineNow.open).toEqual(expect.arrayContaining([expect.objectContaining({ id: e.id, state: 'voting', voted: true, closesAt: NOW + 18 * DAY })]))
    expect(mineNow.voted).toEqual([expect.objectContaining({ id: e.id, title: 'Committee', channel: 'online' })])
    expect(JSON.stringify(mineNow)).not.toContain('"yes"')
    expect((await me(waiting)).open.find((o: { id: string }) => o.id === e.id)).toMatchObject({ voted: false })
    expect((await me(outsider)).open.find((o: { id: string }) => o.id === e.id)).toBeUndefined()

    expect(await count(openForMe, waiting)).toBeGreaterThanOrEqual(1)
    expect((await me(voter)).open.filter((o: { voted: boolean, state: string }) => o.state === 'voting' && !o.voted)).toHaveLength(await count(openForMe, voter))
    expect(await count(mine, outsider)).toBe(0)
    expect(await count(mine, voter)).toBeGreaterThanOrEqual(2)
    expect(await count(readyToDeclare, cast.officer)).toBe(0)
    at(18 * DAY + 60_000)
    await run()
    expect(await count(readyToDeclare, cast.officer)).toBe(1)
    expect(await count(readyToDeclare, voter)).toBe(0)
    expect((await me(voter)).open.find((o: { id: string }) => o.id === e.id)).toBeUndefined()
  })

  it('counts nominations to decide and elections to declare for their returning officer only', async () => {
    at(0)
    const id = (await req('POST', '/api/elections', { title: 'By-election', nominationsOpenAt: NOW + 8 * DAY, nominationsCloseAt: NOW + 15 * DAY, votingOpensAt: NOW + 16 * DAY, votingClosesAt: NOW + 18 * DAY })).body.id as string
    const contest = (await req('POST', `/api/elections/${id}/contests`, { candidateRefs: [], kind: 'seats', title: 'Treasurer', method: 'plurality' })).body.id as string
    const officer = await someone('Officer of this one')
    await req('POST', `/api/elections/${id}/officials`, { accountId: officer.accountId, role: 'returning-officer' })
    await req('POST', `/api/elections/${id}/publish`, {}, officer)
    at(8 * DAY + 60_000)
    await run()
    await req('POST', `/api/elections/contests/${contest}/nominations`, { ballotName: 'Keen' }, await member('Keen'))
    expect(await count(nominationsWaiting, officer)).toBe(1)
    expect(await count(nominationsWaiting, cast.officer)).toBe(0)
    expect(await count(readyToDeclare, officer)).toBe(0)
  })
})
