// EL-12 and EL-14 (N3, N7): a member nominates someone else, who alone accepts or declines; a candidate
// withdraws, leaving the paper before voting opens and shown as withdrawn, and excluded, after.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { env, inContext, person, rows } from '../../../../tests/integration/helpers'
import answersWaiting from '../../server/contributions/core.count/answers-waiting'
import { at, cast, DAY, member, NOW, req, run, someone, useStage, voting } from './stage'
import type { Actor } from './stage'

useStage()

async function withAddress(actor: Actor, address: string): Promise<Actor> {
  await env.DB.prepare('INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, ?, ?, \'self\', ?)')
    .bind(newId('aem'), actor.accountId, address, NOW, NOW).run()
  return actor
}
/** A published election with one seat contest, with nominations open. */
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
const nominate = (contest: string, body: object, actor: Actor) => req('POST', `/api/elections/contests/${contest}/nominate`, body, actor)
const answer = (id: string, body: object, actor: Actor) => req('POST', `/api/elections/nominations/${id}/answer`, body, actor)
const withdraw = (id: string, actor: Actor) => req('POST', `/api/elections/nominations/${id}/withdraw`, {}, actor)
const stateOf = async (id: string) => (await rows<{ state: string, nominated_by: string | null, submitted_at: number | null, withdrawn_at: number | null }>(
  'SELECT state, nominated_by, submitted_at, withdrawn_at FROM elections_nominations WHERE id = ?', id))[0]!
const waiting = (actor: Actor) => inContext(() => answersWaiting.value(actor))
const nomineeOf = async (id: string) => person([], { accountId: (await rows<{ account_id: string }>('SELECT account_id FROM elections_nominations WHERE id = ?', id))[0]!.account_id })

describe('nominating someone else (EL-12)', () => {
  it('waits for the nominee, who alone accepts, and tells them who nominated them', async () => {
    const { id, contest } = await nominating()
    const proposer = await member('Proposer')
    const nominee = await member('Nominee')
    const made = await nominate(contest, { accountId: nominee.accountId, ballotName: 'Nina Nominee' }, proposer)
    expect(made.body).toEqual({ id: expect.any(String), state: 'awaiting-acceptance' })
    expect(await stateOf(made.body.id)).toMatchObject({ state: 'awaiting-acceptance', nominated_by: proposer.accountId, submitted_at: null })
    const told = await rows<{ payload: string }>('SELECT payload FROM core_notifications WHERE account_id = ? AND type_key = \'elections.nomination-request\'', nominee.accountId)
    expect(JSON.parse(told[0]!.payload)).toMatchObject({ id, title: 'Committee', contest: 'Chair', nominator: 'Proposer' })
    expect(await waiting(nominee)).toBe(1)
    expect(await waiting(proposer)).toBe(0)
    expect((await answer(made.body.id, { answer: 'accept' }, proposer)).status).toBe(404)
    expect((await answer(made.body.id, { answer: 'accept' }, nominee)).body).toEqual({ state: 'submitted' })
    expect(await waiting(nominee)).toBe(0)
    expect(await stateOf(made.body.id)).toMatchObject({ state: 'submitted', submitted_at: expect.any(Number) })
    expect((await answer(made.body.id, { answer: 'decline' }, nominee)).body.code).toBe('elections.nomination.not-awaiting')
  })

  it('ends a declined nomination, and refuses yourself, a non-member and a second live one', async () => {
    const { contest } = await nominating()
    const proposer = await member('Keen proposer')
    const reluctant = await member('Reluctant')
    const first = (await nominate(contest, { accountId: reluctant.accountId, ballotName: 'Reluctant' }, proposer)).body.id as string
    expect((await nominate(contest, { accountId: reluctant.accountId, ballotName: 'Reluctant' }, proposer)).body.code).toBe('elections.nomination.already-nominated')
    expect((await answer(first, { answer: 'decline' }, reluctant)).body).toEqual({ state: 'withdrawn' })
    expect(await stateOf(first)).toMatchObject({ state: 'withdrawn', withdrawn_at: expect.any(Number) })
    expect((await nominate(contest, { accountId: reluctant.accountId, ballotName: 'Reluctant' }, proposer)).status).toBe(200)
    expect((await nominate(contest, { accountId: proposer.accountId, ballotName: 'Me' }, proposer)).body.code).toBe('elections.nomination.self')
    const wanted = await member('Wanted')
    expect((await nominate(contest, { accountId: wanted.accountId, ballotName: 'Wanted' }, await someone('Not a member'))).body.code).toBe('elections.not-entitled')
  })

  it('takes no address: the nominee is chosen by name, so an address finds nobody and names nobody (EL-W3)', async () => {
    const { contest } = await nominating()
    const proposer = await member('Address proposer')
    const outsider = await withAddress(await someone('Address outsider'), 'outsider@example.org')
    const byAddress = await nominate(contest, { email: 'outsider@example.org', ballotName: 'Outsider' }, proposer)
    expect(byAddress.status).toBe(422)
    expect(byAddress.body.code).not.toBe('elections.nomination.no-such-person')
    expect((await nominate(contest, { email: 'nobody@example.org', ballotName: 'Nobody' }, proposer)).body.code).not.toBe('elections.nomination.no-such-person')
    expect(await rows('SELECT id FROM elections_nominations WHERE account_id = ?', outsider.accountId)).toEqual([])
  })
})

describe('nominating by name (EL-12, N3 amended 6 December 2026)', () => {
  it('finds only others the electorate includes, by name only, for a member while nominations are open', async () => {
    const { id, contest } = await nominating()
    const proposer = await member('Picker Proposer')
    const fellow = await member('Fiona Fellowmember')
    const outsider = await someone('Fiona Outsider')
    const search = (q: string, actor: Actor) => req('GET', `/api/elections/${id}/nominees?q=${encodeURIComponent(q)}`, undefined, actor)
    const found = await search('Fiona', proposer)
    expect(found.status, JSON.stringify(found.body)).toBe(200)
    expect(found.body.people).toEqual([{ id: fellow.accountId, label: 'Fiona Fellowmember', name: 'Fiona Fellowmember' }])
    expect((await search('Picker', proposer)).body.people).toEqual([])
    expect((await search('Fiona', outsider)).body.code).toBe('elections.not-entitled')

    const made = await nominate(contest, { accountId: fellow.accountId, ballotName: 'Fiona F' }, proposer)
    expect(made.body).toEqual({ id: expect.any(String), state: 'awaiting-acceptance' })
    expect(await stateOf(made.body.id)).toMatchObject({ state: 'awaiting-acceptance', nominated_by: proposer.accountId })
    const refused = await nominate(contest, { accountId: outsider.accountId, ballotName: 'Fiona O' }, proposer)
    expect(refused.body).toMatchObject({ code: 'elections.nomination.not-in-electorate', fields: { accountId: expect.any(String) } })
    expect((await nominate(contest, { accountId: proposer.accountId, ballotName: 'Me' }, proposer)).body.code).toBe('elections.nomination.self')
    expect((await nominate(contest, { ballotName: 'Nobody' }, proposer)).status).toBe(422)
  })

  it('searches within the electorate before the list is cut, so many outsiders of the same name do not hide a member (EL-W1)', async () => {
    const { id } = await nominating()
    const proposer = await member('Crowded Proposer')
    for (let i = 10; i < 32; i++) await someone(`Sam Abbot ${i}`)
    const sam = await member('Sam Patel')
    const found = await req('GET', `/api/elections/${id}/nominees?q=Sam`, undefined, proposer)
    expect(found.body.people).toEqual([{ id: sam.accountId, label: 'Sam Patel', name: 'Sam Patel' }])
  })

  it('never answers to an address, so a member cannot learn whose address it is (EL-W2)', async () => {
    const { id } = await nominating()
    const proposer = await member('Curious Proposer')
    await withAddress(await member('Quentin Quietmember'), 'treasurer-hopeful@example.org')
    const found = await req('GET', `/api/elections/${id}/nominees?q=${encodeURIComponent('treasurer-hopeful@example.org')}`, undefined, proposer)
    expect(found.status).toBe(200)
    expect(found.body.people).toEqual([])
    expect((await req('GET', `/api/elections/${id}/nominees?q=Quentin`, undefined, proposer)).body.people).toHaveLength(1)
  })
})

describe('withdrawing (EL-14)', () => {
  it('leaves the paper before voting opens', async () => {
    const { id, contest } = await nominating()
    const stayer = await member('Stayer')
    const leaver = await member('Leaver')
    const stand = async (who: Actor) => (await req('POST', `/api/elections/contests/${contest}/nominations`, { ballotName: who.name }, who)).body.id as string
    const stays = await stand(stayer)
    const leaves = await stand(leaver)
    await req('POST', `/api/elections/contests/${contest}/nominations`, { ballotName: 'Third' }, await member('Third')).then(r => req('POST', `/api/elections/nominations/${r.body.id}/decide`, { decision: 'valid' }, cast.officer))
    for (const n of [stays, leaves]) await req('POST', `/api/elections/nominations/${n}/decide`, { decision: 'valid' }, cast.officer)
    expect((await withdraw(leaves, stayer)).status).toBe(404)
    expect((await withdraw(leaves, leaver)).body).toEqual({ state: 'withdrawn' })
    expect((await withdraw(leaves, leaver)).body.code).toBe('elections.nomination.not-live')
    at(16 * DAY + 60_000)
    await run()
    const paper = (await req('GET', `/api/elections/${id}/paper`, undefined, await member('Voter'))).body.contests[0]
    expect(paper.candidates.map((c: { ballotName: string }) => c.ballotName).sort()).toEqual(['Stayer', 'Third'])
  })

  it('after voting opens, stays on the paper as withdrawn, is excluded from the count, and is refused once voting closes', async () => {
    const e = await voting([{ body: { kind: 'seats', title: 'Chair', method: 'stv', seats: 1, includeRon: false }, candidates: ['Ann', 'Bob'] }])
    const [contest] = e.contests
    const { Ann, Bob } = e.candidates
    expect((await withdraw(Bob!, await nomineeOf(Bob!))).body).toEqual({ state: 'withdrawn' })
    const voter = await member('Voter for Bob')
    const paper = (await req('GET', `/api/elections/${e.id}/paper`, undefined, voter)).body.contests
    expect(paper).toHaveLength(1)
    expect(paper[0].candidates).toEqual(expect.arrayContaining([{ id: Bob, ballotName: 'Bob', withdrawn: true }, { id: Ann, ballotName: 'Ann', withdrawn: false }]))
    expect((await req('POST', `/api/elections/${e.id}/vote`, { ballots: [{ contestId: contest, choices: [Bob, Ann] }] }, voter)).status).toBe(200)
    await req('POST', `/api/elections/${e.id}/vote`, { ballots: [{ contestId: contest, choices: [Bob] }] }, await member('Only Bob'))
    at(18 * DAY + 60_000)
    await run()
    expect((await withdraw(Ann!, await nomineeOf(Ann!))).body.code).toBe('elections.nomination.too-late')
    await req('POST', `/api/elections/contests/${contest}/count`, {}, cast.officer)
    const count = (await req('GET', `/api/elections/contests/${contest}/count`, undefined, cast.officer)).body.count
    expect(count.outcome.elected).toEqual([Ann])
  })
})
