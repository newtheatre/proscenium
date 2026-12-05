// EL-31 and EL-32: an erasure waits while its person is on the register of an election not yet final,
// and then leaves counts, turnout and results true; the prune clears ballots, who voted and
// unsuccessful manifestos and photos once each retention period after final has passed.
import { describe, expect, it } from 'vitest'
import { createUnit, newId, nowMs } from '#kit'
import { eraseAccount, erasureHolds } from '../../../core/server/identity/erasure'
import { policyContext } from '../../../core/server/policies/service'
import { inContext, rows, server } from '../../../../tests/integration/helpers'
import declarePost from '../../server/api/elections/[id]/declare.post'
import resultsGet from '../../server/api/elections/[id]/results.get'
import prune from '../../server/tasks/prune-elections'
import { at, cast, DAY, member, req, run, useStage, voting } from './stage'
import type { Actor } from './stage'

useStage()

const HOUR = 3_600_000
const YEAR = 365 * DAY
const FINAL = 18 * DAY + 60_000 + 48 * HOUR + 60_000
const extra = server({ 'POST /api/elections/:id/declare': declarePost, 'GET /api/elections/:id/results': resultsGet })
async function call<T = any>(method: string, path: string, actor: Actor): Promise<{ status: number, body: T }> {
  const headers = { 'content-type': 'application/json', 'host': 'test', 'idempotency-key': newId('idem'), 'x-test-actor': JSON.stringify({ ...actor, reassertedAt: nowMs() }) }
  const r = await extra(new Request(`https://test${path}`, { method, headers, body: method === 'POST' ? '{}' : undefined }))
  return { status: r.status, body: await r.json() as T }
}
const pruneNow = () => inContext(() => prune(createUnit().view(), { dueAt: nowMs() }) as Promise<void>)

/** An election taken to final: a one-seat plurality contest won by Win over Lose, two voters. */
async function finalElection() {
  const e = await voting([{ body: { kind: 'seats', title: 'Chair', method: 'plurality' }, candidates: ['Win', 'Lose'] }])
  await rows('UPDATE elections_nominations SET manifesto = \'My plans\' WHERE id IN (?, ?)', e.candidates.Win, e.candidates.Lose)
  const voters = [await member('First voter'), await member('Second voter')]
  for (const v of voters) await req('POST', `/api/elections/${e.id}/vote`, { ballots: [{ contestId: e.contests[0], choices: [e.candidates.Win] }] }, v)
  return { ...e, voters }
}
async function makeFinal(id: string, contest: string): Promise<void> {
  at(18 * DAY + 60_000)
  await run()
  await req('POST', `/api/elections/contests/${contest}/count`, {}, cast.officer)
  await call('POST', `/api/elections/${id}/declare`, cast.officer)
  at(FINAL)
  await run()
}
const winnerOf = async (nomination: string) => (await rows<{ account_id: string }>('SELECT account_id FROM elections_nominations WHERE id = ?', nomination))[0]!.account_id

describe('erasure (EL-31)', () => {
  it('waits while the person is on the register of an election not yet final', async () => {
    const e = await finalElection()
    const voter = e.voters[0]!.accountId!
    expect(await inContext(() => erasureHolds(voter))).toContain('elections.on-register')
    await makeFinal(e.id, e.contests[0]!)
    expect(await inContext(() => erasureHolds(voter))).not.toContain('elections.on-register')
  })

  it('leaves turnout and results true, and shows an erased winner as a former candidate', async () => {
    const e = await finalElection()
    await makeFinal(e.id, e.contests[0]!)
    await inContext(() => eraseAccount(e.voters[0]!.accountId!))
    const winner = await winnerOf(e.candidates.Win!)
    await inContext(() => eraseAccount(winner))
    const results = (await call('GET', `/api/elections/${e.id}/results`, e.voters[1]!)).body
    expect(results.turnout).toBe(2)
    expect(results.results[0].elected).toEqual([{ id: e.candidates.Win, ballotName: expect.any(String), former: true }])
    expect(await rows('SELECT count(*) AS n FROM elections_register WHERE election_id = ? AND voted = 1', e.id)).toEqual([{ n: 2 }])
  })
})

describe('the prune (EL-32)', () => {
  it('deletes ballots, unlinks who voted and clears unsuccessful manifestos once the periods pass', async () => {
    const e = await finalElection()
    await makeFinal(e.id, e.contests[0]!)
    await pruneNow()
    expect(await rows('SELECT count(*) AS n FROM elections_ballots WHERE election_id = ?', e.id)).toEqual([{ n: 2 }])

    at(FINAL + YEAR + DAY)
    await pruneNow()
    expect(await rows('SELECT count(*) AS n FROM elections_ballots WHERE election_id = ?', e.id)).toEqual([{ n: 0 }])
    const register = await rows<{ account_id: string, voted: number }>('SELECT account_id, voted FROM elections_register WHERE election_id = ?', e.id)
    expect(register).toHaveLength(2)
    expect(register.map(r => r.account_id)).not.toContain(e.voters[0]!.accountId)
    expect(await rows('SELECT id FROM core_accounts WHERE id IN (?, ?)', register[0]!.account_id, register[1]!.account_id)).toEqual([])
    expect(await rows('SELECT id, manifesto FROM elections_nominations WHERE id IN (?, ?) ORDER BY ballot_name', e.candidates.Lose, e.candidates.Win))
      .toEqual([{ id: e.candidates.Lose, manifesto: null }, { id: e.candidates.Win, manifesto: 'My plans' }])
    expect(await rows('SELECT figures FROM elections_log WHERE election_id = ? AND action = \'ballots-pruned\'', e.id)).toEqual([{ figures: JSON.stringify({ ballots: 2 }) }])
    expect((await call('GET', `/api/elections/${e.id}/results`, cast.manager)).body.turnout).toBe(2)

    await pruneNow()
    expect(await rows('SELECT count(*) AS n FROM elections_log WHERE election_id = ? AND action = \'ballots-pruned\'', e.id)).toEqual([{ n: 1 }])
  })

  it('clears an unsuccessful candidate\'s photos with the manifestos, a turned-down one too, and keeps the winner\'s (EL-15)', async () => {
    const e = await finalElection()
    await rows('UPDATE elections_nominations SET manifesto = NULL WHERE id = ?', e.candidates.Lose)
    const photo = (owner: string, state = 'ready') => rows(`INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, text_class, media_type, byte_size, sha256, access, state, created_at)
      VALUES (?, ?, 'elections.nomination', ?, 'elections.candidate-photo', 'personal', 'image/png', 1, 'x', 'record', ?, ?)`, `fil_${owner}_${state}`, `files/${owner}/${state}`, owner, state, nowMs())
    await photo(e.candidates.Win!)
    await photo(e.candidates.Lose!)
    await photo(e.candidates.Lose!, 'rejected')
    await makeFinal(e.id, e.contests[0]!)
    at(FINAL + YEAR + DAY)
    await pruneNow()
    expect(await rows('SELECT owner_id, state FROM core_files WHERE owner_type = \'elections.nomination\' AND owner_id IN (?, ?) ORDER BY owner_id = ?, id', e.candidates.Win, e.candidates.Lose, e.candidates.Lose))
      .toEqual([{ owner_id: e.candidates.Win, state: 'ready' }, { owner_id: e.candidates.Lose, state: 'deleted' }, { owner_id: e.candidates.Lose, state: 'deleted' }])
  })
})

describe('the privacy notice (part 5)', () => {
  it('says what the register and nominations hold, that ballots name nobody, and how long each is kept', async () => {
    const rowsOf = (await inContext(() => policyContext())).tables['privacy-records']!.rows
    const line = (start: string) => rowsOf.find(r => r[0]!.startsWith(start))
    expect(line('Whether you voted')).toEqual([expect.stringContaining('never what you voted for'), expect.any(String), expect.any(String), '1 year'])
    expect(line('Nominations you made')?.[3]).toBe('1 year')
    expect(line('Ballots, which hold')?.[0]).toContain('nothing that says whose they are')
  })
})
