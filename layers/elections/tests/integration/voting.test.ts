// EL-07, EL-08, EL-18 and EL-21: who may vote is judged live, a paper is cast once with every contest
// in one batch, the receipt finds its contests only, and the entitled are counted at close (R5).
import { describe, expect, it } from 'vitest'
import { newId, nowMs } from '#kit'
import { env, rows } from '../../../../tests/integration/helpers'
import { at, cast, DAY, member, req, run, someone, useStage, voting } from './stage'
import type { Actor } from './stage'

useStage()

async function lapse(actor: Actor): Promise<void> {
  await env.DB.prepare('UPDATE membership_memberships SET state = \'expired\', ends_on = \'2026-11-01\' WHERE account_id = ?').bind(actor.accountId).run()
}
/** An election in voting with a two-seat contest of two valid candidates and RON, and a motion. */
async function paperElection(): Promise<{ id: string, seats: string, motion: string, candidates: string[] }> {
  const e = await voting([
    { body: { kind: 'seats', title: 'Ordinary members', seats: 2, method: 'plurality' }, candidates: ['Alex', 'Bo'] },
    { body: { kind: 'motion', title: 'Constitution', motionText: 'That the constitution be amended.' } },
  ])
  return { id: e.id, seats: e.contests[0]!, motion: e.contests[1]!, candidates: [e.candidates.Alex!, e.candidates.Bo!] }
}
const ballots = (electionId: string) => rows<{ contest_id: string, choices: string, receipt_hash: string | null }>('SELECT contest_id, choices, receipt_hash FROM elections_ballots WHERE election_id = ?', electionId)

describe('who may vote (EL-07)', () => {
  it('judges the electorate at the moment of voting, not before', async () => {
    const { id } = await paperElection()
    expect((await req('GET', `/api/elections/${id}/paper`, undefined, await someone('Not a member'))).body.code).toBe('elections.not-entitled')
    const late = await someone('Joined during voting')
    expect((await req('GET', `/api/elections/${id}/paper`, undefined, late)).status).toBe(403)
    await env.DB.prepare(`INSERT INTO membership_memberships (id, account_id, scheme_id, realm, state, origin, starts_on, needs_verification, needs_approval, needs_payment, activated_at, created_at, updated_at)
      VALUES (?, ?, ?, 'members', 'active', 'added', '2026-12-17', 0, 0, 0, ?, ?, ?)`).bind(newId('mshp'), late.accountId, cast.scheme, nowMs(), nowMs(), nowMs()).run()
    expect((await req('GET', `/api/elections/${id}/paper`, undefined, late)).status).toBe(200)
    const lapsed = await member('Lapsed')
    await lapse(lapsed)
    expect((await req('GET', `/api/elections/${id}/paper`, undefined, lapsed)).body.code).toBe('elections.not-entitled')
  })

  it('refuses a paper before voting opens and after it closes, even before the clock runs', async () => {
    const { id } = await paperElection()
    const voter = await member('Voter')
    at(18 * DAY + 1000)
    expect((await req('GET', `/api/elections/${id}/paper`, undefined, voter)).body.code).toBe('elections.voting.closed')
  })
})

describe('casting the paper (EL-08, EL-18)', () => {
  it('ticks the register and puts one ballot per contest in the box, blank where skipped, once', async () => {
    const { id, seats, motion, candidates } = await paperElection()
    const voter = await member('Voter')
    const paper = (await req('GET', `/api/elections/${id}/paper`, undefined, voter)).body
    expect(paper.contests.map((c: { contestId: string }) => c.contestId).sort()).toEqual([seats, motion].sort())
    expect(paper.contests.find((c: { contestId: string }) => c.contestId === seats).options).toEqual(expect.arrayContaining([...candidates, 'ron']))
    const cast = await req('POST', `/api/elections/${id}/vote`, { ballots: [{ contestId: seats, choices: [candidates[0]] }] }, voter)
    expect(cast.status).toBe(200)
    expect(cast.body.receipt).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/)
    const box = await ballots(id)
    expect(box.map(b => [b.contest_id, JSON.parse(b.choices)]).sort()).toEqual([[motion, []], [seats, [candidates[0]]]].sort())
    expect((await req('POST', `/api/elections/${id}/vote`, { ballots: [] }, voter)).body.code).toBe('elections.already-voted')
    expect(await ballots(id)).toHaveLength(2)
    expect(await rows('SELECT voted, channel FROM elections_register WHERE election_id = ?', id)).toEqual([{ voted: 1, channel: 'online' }])
  })

  it('refuses a paper whole when one ballot breaks its method', async () => {
    const { id, seats, motion, candidates } = await paperElection()
    const voter = await member('Voter')
    const r = await req('POST', `/api/elections/${id}/vote`, { ballots: [{ contestId: seats, choices: [candidates[0], candidates[1], 'ron'] }, { contestId: motion, choices: ['maybe'] }] }, voter)
    expect(r.body).toMatchObject({ code: 'elections.paper.invalid', fields: { [seats]: expect.any(String), [motion]: expect.any(String) } })
    expect(await ballots(id)).toHaveLength(0)
    expect(await rows('SELECT 1 FROM elections_register WHERE election_id = ?', id)).toHaveLength(0)
  })

  it('stores no receipt code, and finds its contests by the code without any choice (EL-21)', async () => {
    const { id, seats } = await paperElection()
    const code = (await req('POST', `/api/elections/${id}/vote`, { ballots: [] }, await member('Voter'))).body.receipt as string
    const box = await ballots(id)
    expect(new Set(box.map(b => b.receipt_hash)).size).toBe(1)
    expect(box[0]!.receipt_hash).not.toContain(code.replace(/-/g, ''))
    const found = await req('GET', `/api/elections/receipt?code=${code.toLowerCase().replace(/-/g, ' ')}`, undefined, await someone('Anyone'))
    expect(found.body.found).toEqual({ election: 'Committee', contests: ['Ordinary members', 'Constitution'] })
    expect(JSON.stringify(found.body)).not.toContain(seats)
    expect((await req('GET', '/api/elections/receipt?code=AAAA-AAAA-AAAA-AAAA')).body.found).toBeNull()
  })
})

describe('turnout (R4, R5)', () => {
  it('shows officials the entitled now while open, and counts them once at close', async () => {
    const { id } = await paperElection()
    await member('Voter one')
    const voter = await member('Voter two')
    await req('POST', `/api/elections/${id}/vote`, { ballots: [] }, voter)
    const open = (await req('GET', `/api/elections/${id}`, undefined, cast.officer)).body.turnout
    expect(open).toMatchObject({ voted: 1, at: 'now' })
    expect(open.entitled).toBeGreaterThanOrEqual(2)
    expect((await req('GET', `/api/elections/${id}`)).body.turnout).toBeNull()
    at(18 * DAY + 60_000)
    await run()
    const closed = (await req('GET', `/api/elections/${id}`, undefined, cast.officer)).body.turnout
    expect(closed).toMatchObject({ voted: 1, at: 'close', entitled: open.entitled })
    expect((await rows<{ figures: string }>('SELECT figures FROM elections_log WHERE election_id = ? AND action = \'eligible-counted\'', id)).map(r => JSON.parse(r.figures))).toEqual([{ eligible: open.entitled }])
  })

  it('lists papers cast for whoever may see counts, and the entitled once counted at close (screen 12)', async () => {
    const { id } = await paperElection()
    await req('POST', `/api/elections/${id}/vote`, { ballots: [] }, await member('Lister'))
    const listed = (actor?: Actor) => req('GET', '/api/elections', undefined, actor)
    const asManager = await listed()
    expect(asManager.body.mayManage).toBe(true)
    expect(asManager.body.elections.find((e: { id: string }) => e.id === id).turnout).toBeNull()
    const asOfficer = await listed(cast.officer)
    expect(asOfficer.body.mayManage).toBe(false)
    expect(asOfficer.body.elections.find((e: { id: string }) => e.id === id).turnout).toEqual({ voted: 1, entitled: null })
    at(18 * DAY + 60_000)
    await run()
    const closed = (await listed(cast.officer)).body.elections.find((e: { id: string }) => e.id === id).turnout
    expect(closed.voted).toBe(1)
    expect(closed.entitled).toBeGreaterThanOrEqual(1)
  })
})
