// EL-22 (part 5): the electorate hears of each stage once, a page at a time; a nominee hears the
// decision; a voter gets a confirmation with no choices; the reminder goes only to those yet to vote.
import { beforeEach, describe, expect, it } from 'vitest'
import { newId, nowMs } from '#kit'
import { runJob } from '#kit/jobs'
import { deliver, inContext, rows, sent, server } from '../../../../tests/integration/helpers'
import cancelPost from '../../server/api/elections/[id]/cancel.post'
import declarePost from '../../server/api/elections/[id]/declare.post'
import { at, cast, DAY, member, NOW, req, run, someone, useStage } from './stage'
import type { Actor } from './stage'

useStage()

const extra = server({ 'POST /api/elections/:id/declare': declarePost, 'POST /api/elections/:id/cancel': cancelPost })
async function call(path: string, body: object, actor: Actor): Promise<number> {
  const headers = { 'content-type': 'application/json', 'host': 'test', 'idempotency-key': newId('idem'), 'x-test-actor': JSON.stringify({ ...actor, reassertedAt: nowMs() }) }
  return (await extra(new Request(`https://test${path}`, { method: 'POST', headers, body: JSON.stringify(body) }))).status
}
const told = async (who: Actor, electionId: string) => (await rows<{ type_key: string }>(
  'SELECT type_key FROM core_notifications WHERE account_id = ? AND subject_id = ? ORDER BY created_at, type_key', who.accountId, electionId)).map(r => r.type_key)
const variables = async (who: Actor, type: string) => JSON.parse((await rows<{ payload: string }>('SELECT payload FROM core_notifications WHERE account_id = ? AND type_key = ?', who.accountId, type))[0]!.payload)
/** The reminder waits on the queue; run it as the queue would once its time has come. */
async function runReminder(electionId: string): Promise<void> {
  const queued = await rows<{ id: string }>('SELECT id FROM core_jobs WHERE name = \'elections.send-notices\' AND state = \'queued\' AND payload LIKE ? AND payload LIKE \'%voting-reminder%\'', `%${electionId}%`)
  for (const job of queued) await inContext(() => runJob(job.id), { kind: 'job' } as never)
}

async function scheduled(): Promise<string> {
  at(0)
  const id = (await req('POST', '/api/elections', { title: 'Committee', nominationsOpenAt: NOW + 8 * DAY, nominationsCloseAt: NOW + 15 * DAY, votingOpensAt: NOW + 16 * DAY, votingClosesAt: NOW + 18 * DAY })).body.id as string
  await req('POST', `/api/elections/${id}/contests`, { candidateRefs: [], kind: 'seats', title: 'Chair', method: 'plurality' })
  await req('POST', `/api/elections/${id}/officials`, { accountId: cast.officer.accountId, role: 'returning-officer' })
  expect((await req('POST', `/api/elections/${id}/publish`, {}, cast.officer)).status).toBe(200)
  return id
}

beforeEach(() => {
  sent.length = 0
})

describe('notices (EL-22)', () => {
  it('tells the electorate of each stage once, and each nominee of the decision', async () => {
    const voter = await member('Prompt voter')
    const slow = await member('Slow voter')
    const outsider = await someone('Not a member')
    const id = await scheduled()
    await deliver()
    expect(await told(voter, id)).toEqual(['elections.notice'])
    expect(await told(outsider, id)).toEqual([])

    at(8 * DAY + 60_000)
    await run()
    await deliver()
    expect(await told(voter, id)).toEqual(['elections.notice', 'elections.nominations-open'])
    const contest = (await req('GET', `/api/elections/${id}`)).body.contests[0].id as string
    const standing = await member('Candidate')
    const refused = await member('Refused')
    const stand = async (who: Actor) => (await req('POST', `/api/elections/contests/${contest}/nominations`, { ballotName: newId('name') }, who)).body.id as string
    const winner = await stand(standing)
    await req('POST', `/api/elections/nominations/${winner}/decide`, { decision: 'valid' }, cast.officer)
    await req('POST', `/api/elections/nominations/${await stand(await member('Rival'))}/decide`, { decision: 'valid' }, cast.officer)
    await req('POST', `/api/elections/nominations/${await stand(refused)}/decide`, { decision: 'rejected', reason: 'The nomination came in after the close.' }, cast.officer)
    expect(await told(standing, id)).toContain('elections.nomination-valid')
    expect(await variables(refused, 'elections.nomination-rejected')).toMatchObject({ contest: 'Chair', reason: 'The nomination came in after the close.' })

    at(16 * DAY + 60_000)
    await run()
    await deliver()
    expect(await told(slow, id)).toContain('elections.voting-open')
    expect((await req('POST', `/api/elections/${id}/vote`, { ballots: [{ contestId: contest, choices: [winner] }] }, voter)).status).toBe(200)
    expect((await told(voter, id)).sort()).toEqual(['elections.cast', 'elections.nominations-open', 'elections.notice', 'elections.voting-open'])
    expect(await variables(voter, 'elections.cast')).toEqual({ id, title: 'Committee' })

    at(17 * DAY + 60_000)
    await runReminder(id)
    expect(await told(slow, id)).toContain('elections.voting-reminder')
    expect(await told(voter, id)).not.toContain('elections.voting-reminder')

    at(18 * DAY + 60_000)
    await run()
    expect((await req('POST', `/api/elections/contests/${contest}/count`, {}, cast.officer)).status).toBe(200)
    expect(await call(`/api/elections/${id}/declare`, {}, cast.officer)).toBe(200)
    await deliver()
    for (const who of [voter, slow, standing, refused]) expect(await told(who, id)).toContain('elections.results-declared')
    expect((await told(voter, id)).filter(t => t === 'elections.notice')).toHaveLength(1)
  })

  it('waits with the reminder while voting is still far from closing', async () => {
    const slow = await member('Waiting voter')
    const id = await scheduled()
    at(16 * DAY + 60_000)
    await run()
    await deliver()
    await runReminder(id)
    expect(await told(slow, id)).not.toContain('elections.voting-reminder')
    expect((await rows('SELECT id FROM core_jobs WHERE name = \'elections.send-notices\' AND state = \'queued\' AND payload LIKE ?', `%${id}%`)).length).toBe(1)
  })

  it('tells everyone told before that an election is cancelled, with the reason, and nobody for a draft', async () => {
    const voter = await member('Cancelled voter')
    const id = await scheduled()
    expect(await call(`/api/elections/${id}/cancel`, { reason: 'The general meeting was postponed.' }, cast.manager)).toBe(200)
    await deliver()
    expect(await told(voter, id)).toEqual(['elections.cancelled'])
    expect(await variables(voter, 'elections.cancelled')).toMatchObject({ reason: 'The general meeting was postponed.' })
    at(0)
    const draft = (await req('POST', '/api/elections', { title: 'Draft', votingOpensAt: NOW + 16 * DAY, votingClosesAt: NOW + 18 * DAY })).body.id as string
    await call(`/api/elections/${draft}/cancel`, { reason: 'Not needed.' }, cast.manager)
    await deliver()
    expect(await told(voter, draft)).toEqual([])
  })

  it('sends to a large electorate a page at a time, everyone once', async () => {
    for (let i = 0; i < 105; i++) await member(`Many ${i}`)
    const id = await scheduled()
    await deliver()
    const counts = await rows<{ n: number, people: number }>('SELECT count(*) AS n, count(DISTINCT account_id) AS people FROM core_notifications WHERE subject_id = ? AND type_key = \'elections.notice\'', id)
    expect(counts[0]!.n).toBe(counts[0]!.people)
    expect(counts[0]!.n).toBeGreaterThan(105)
  })
})
