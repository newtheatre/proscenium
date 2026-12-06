// EL-27 to EL-29 (rules B8, C1, C7): at a general meeting a teller finds one voter and hands over a
// paper, enters the papers in batches, and records a show of hands; counting waits for paper entry.
import { beforeEach, describe, expect, it } from 'vitest'
import { rows } from '../../../../tests/integration/helpers'
import { at, cast, DAY, member, req, run, someone, useStage, voting } from './stage'
import type { Actor } from './stage'

useStage()

const motion = { kind: 'motion', title: 'Constitution', motionText: 'That the constitution be amended.' }
const hands = { kind: 'motion', title: 'Thanks', motionText: 'That the meeting thanks the outgoing committee.', voting: 'show-of-hands' }
let teller: Actor
let election: { id: string, ballot: string, hands: string }

async function meeting(): Promise<void> {
  const e = await voting([{ body: motion }, { body: hands }])
  teller = await someone('Teller')
  await req('POST', `/api/elections/${e.id}/officials`, { accountId: teller.accountId, role: 'teller' })
  election = { id: e.id, ballot: e.contests[0]!, hands: e.contests[1]! }
}
const desk = (path = '', actor = teller) => req('GET', `/api/elections/${election.id}/desk${path}`, undefined, actor)
const handOver = (who: Actor, actor = teller) => req('POST', `/api/elections/${election.id}/desk/${who.accountId}`, {}, actor)
const papers = (list: { choices: string[], spoilt?: boolean }[], actor = teller) => req('POST', `/api/elections/contests/${election.ballot}/papers`, { papers: list }, actor)
const yes = (n: number) => Array.from({ length: n }, () => ({ choices: ['yes'] }))
async function handOverMany(n: number): Promise<void> {
  for (let i = 0; i < n; i++) expect((await handOver(await member(`In person ${i}`))).status).toBe(200)
}

beforeEach(meeting)

describe('the meeting desk (EL-27)', () => {
  it('finds one voter, checks them live and marks them voted in person', async () => {
    const voter = await member('At the meeting')
    expect((await desk(`/${voter.accountId}`)).body).toMatchObject({ accountId: voter.accountId, name: 'At the meeting', standing: 'may-vote' })
    expect((await handOver(voter)).status).toBe(200)
    expect((await desk(`/${voter.accountId}`)).body).toMatchObject({ standing: 'voted', channel: 'in-person' })
    expect((await handOver(voter)).body.code).toBe('elections.already-voted')
    expect((await req('GET', `/api/elections/${election.id}/paper`, undefined, voter)).body.code).toBe('elections.already-voted')
    expect(await rows('SELECT voted, channel FROM elections_register WHERE election_id = ?', election.id)).toEqual([{ voted: 1, channel: 'in-person' }])
  })

  it('refuses someone who voted online, and someone not entitled, with the reason', async () => {
    const online = await member('Voted online')
    await req('POST', `/api/elections/${election.id}/vote`, { ballots: [] }, online)
    expect((await desk(`/${online.accountId}`)).body).toMatchObject({ standing: 'voted', channel: 'online' })
    expect((await handOver(online)).body.code).toBe('elections.already-voted')
    const outsider = await someone('Not a member')
    expect((await desk(`/${outsider.accountId}`)).body).toMatchObject({ standing: 'not-entitled', reason: expect.any(String) })
    expect((await handOver(outsider)).body.code).toBe('elections.not-entitled')
  })

  it('shows the turnout and the contests to tellers only', async () => {
    await handOverMany(2)
    await req('POST', `/api/elections/${election.id}/vote`, { ballots: [] }, await member('Online'))
    const view = (await desk()).body
    expect(view.turnout).toMatchObject({ voted: 3, inPerson: 2 })
    expect(view.contests.map((c: { id: string }) => c.id)).toEqual([election.ballot, election.hands])
    expect(view.contests[0]).toMatchObject({ voting: 'ballot', papersEntered: 0, paper: { contestId: election.ballot, options: ['yes', 'no', 'abstain'] } })
    expect(view.contests[1]).toMatchObject({ voting: 'show-of-hands', paper: null, tally: null })
    expect((await req('GET', `/api/elections/${election.id}/voters?q=In%20person`)).status).toBe(403)
    expect((await req('GET', `/api/elections/${election.id}/voters?q=In%20person`, undefined, teller)).body.people.length).toBeGreaterThan(0)
    expect((await desk('', await member('Nosy'))).status).toBe(403)
    expect((await handOver(await member('Someone'), await member('Not a teller'))).status).toBe(403)
  })

  it('refuses a paper once voting has closed', async () => {
    const late = await member('Late')
    at(18 * DAY + 1000)
    expect((await handOver(late)).body.code).toBe('elections.voting.closed')
  })
})

describe('paper ballots (EL-28)', () => {
  it('takes batches of at least the minimum group, never more papers than were handed out', async () => {
    await handOverMany(6)
    expect((await papers(yes(4))).body.code).toBe('elections.paper.batch-small')
    expect((await papers(yes(7))).body.code).toBe('elections.paper.too-many')
    const wrong = await papers([...yes(4), { choices: ['maybe'] }])
    expect(wrong.status).toBe(422)
    expect(wrong.body.fields).toHaveProperty('papers.4')
    expect((await papers([...yes(4), { choices: [], spoilt: true }])).status).toBe(200)
    expect((await papers(yes(1))).status).toBe(200)
    expect((await papers(yes(1))).body.code).toBe('elections.paper.too-many')
    expect(await rows('SELECT source, spoilt, count(*) AS n FROM elections_ballots WHERE contest_id = ? GROUP BY source, spoilt ORDER BY spoilt', election.ballot))
      .toEqual([{ source: 'paper', spoilt: 0, n: 5 }, { source: 'paper', spoilt: 1, n: 1 }])
    expect((await desk()).body.contests[0]).toMatchObject({ papersEntered: 6 })
  })

  it('waits for the returning officer to finish paper entry before counting (C1)', async () => {
    await handOverMany(5)
    await papers(yes(5))
    await req('POST', `/api/elections/contests/${election.hands}/tally`, { for: 3, against: 1, abstain: 0 }, teller)
    at(18 * DAY + 60_000)
    await run()
    expect((await req('POST', `/api/elections/contests/${election.ballot}/count`, {}, cast.officer)).body.code).toBe('elections.count.paper-entry-open')
    expect((await req('POST', `/api/elections/${election.id}/paper-entry`, {}, teller)).status).toBe(403)
    expect((await req('POST', `/api/elections/${election.id}/paper-entry`, {}, cast.officer)).status).toBe(200)
    expect((await req('POST', `/api/elections/${election.id}/paper-entry`, {}, cast.officer)).body.code).toBe('elections.paper-entry.finished')
    expect((await papers(yes(1))).body.code).toBe('elections.paper-entry.finished')
    expect((await rows<{ figures: string }>('SELECT figures FROM elections_log WHERE election_id = ? AND action = \'paper-entry-finished\'', election.id)).map(r => JSON.parse(r.figures))).toEqual([{ handedOver: 5 }])
    expect((await req('POST', `/api/elections/contests/${election.ballot}/count`, {}, cast.officer)).status).toBe(200)
    expect((await req('POST', `/api/elections/${election.id}/declare`, {}, cast.officer)).status).toBe(200)
    const declared = (await req('GET', `/api/elections/${election.id}/results`)).body.results as { contestId: string, figures: unknown }[]
    expect(declared.find(r => r.contestId === election.ballot)).toMatchObject({ carried: true, figures: { for: 5, against: 0, abstain: 0 } })
  })

  it('refuses paper entry before voting has closed for the returning officer', async () => {
    expect((await req('POST', `/api/elections/${election.id}/paper-entry`, {}, cast.officer)).body.code).toBe('elections.paper-entry.not-closed')
  })
})

describe('a show of hands (EL-29)', () => {
  it('stores each tally, and the result uses the latest', async () => {
    const tally = (body: object, contest = election.hands, actor = teller) => req('POST', `/api/elections/contests/${contest}/tally`, body, actor)
    expect((await tally({ for: 20, against: 3, abstain: 1 })).status).toBe(200)
    expect((await tally({ for: 2, against: 30, abstain: 1 })).status).toBe(200)
    expect((await tally({ for: 1, against: 0, abstain: 0 }, election.ballot)).body.code).toBe('elections.tally.not-show-of-hands')
    expect((await tally({ for: -1, against: 0, abstain: 0 })).status).toBe(422)
    expect((await tally({ for: 1, against: 0, abstain: 0 }, election.hands, await member('Not a teller'))).status).toBe(403)
    expect((await desk()).body.contests[1]).toMatchObject({ voting: 'show-of-hands', tally: { for: 2, against: 30, abstain: 1 } })
    expect(await rows('SELECT count(*) AS n FROM elections_log WHERE election_id = ? AND action = \'tally-recorded\'', election.id)).toEqual([{ n: 2 }])
    at(18 * DAY + 60_000)
    await run()
    await req('POST', `/api/elections/contests/${election.ballot}/count`, {}, cast.officer)
    expect((await req('POST', `/api/elections/${election.id}/declare`, {}, cast.officer)).status).toBe(200)
    expect(await rows('SELECT carried FROM elections_results WHERE contest_id = ?', election.hands)).toEqual([{ carried: 0 }])
    const declared = (await req('GET', `/api/elections/${election.id}/results`)).body.results as { contestId: string, figures: unknown }[]
    expect(declared.find(r => r.contestId === election.hands)).toMatchObject({ carried: false, figures: { for: 2, against: 30, abstain: 1 } })
    expect(declared.find(r => r.contestId === election.ballot)).toMatchObject({ figures: { for: 0, against: 0, abstain: 0 } })
  })
})
