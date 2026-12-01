// EL-09 and EL-10: the returning officer counts each contest once voting has closed, the count is stored
// whole with its digest, a recount names the count it repeats, and a tie waits for a lot (C1 to C5).
import { describe, expect, it } from 'vitest'
import { inContext, rows } from '../../../../tests/integration/helpers'
import tiesWaiting from '../../server/contributions/core.count/ties-waiting'
import { at, cast, DAY, member, req, run, someone, useStage, voting } from './stage'
import type { Actor } from './stage'

useStage()

async function votes(electionId: string, contestId: string, papers: string[][]): Promise<void> {
  for (const [i, choices] of papers.entries())
    expect((await req('POST', `/api/elections/${electionId}/vote`, { ballots: [{ contestId, choices }] }, await member(`Voter ${i}`))).status).toBe(200)
}
const close = async () => {
  at(18 * DAY + 60_000)
  await run()
}
const count = (contestId: string) => req('POST', `/api/elections/contests/${contestId}/count`, {}, cast.officer)
const ties = (actor: Actor) => inContext(() => tiesWaiting.value({ ...actor, kind: 'person' } as Actor))

describe('counting a contest (EL-09)', () => {
  it('counts by STV once voting has closed, stores every stage, and a recount repeats it', async () => {
    const e = await voting([{ body: { kind: 'seats', title: 'Ordinary members', seats: 2, method: 'stv', includeRon: false }, candidates: ['Ali', 'Bea', 'Cal'] }])
    const [contest] = e.contests
    const { Ali, Bea, Cal } = e.candidates
    await votes(e.id, contest!, [[Ali!, Bea!], [Ali!, Bea!], [Ali!, Cal!], [Bea!], [Cal!, Bea!], []])
    expect((await count(contest!)).body.code).toBe('elections.count.not-closed')
    await close()
    expect((await req('POST', `/api/elections/contests/${contest}/count`, {})).status).toBe(403)
    const first = await count(contest!)
    expect(first.body).toMatchObject({ countId: expect.any(String) })
    const view = (await req('GET', `/api/elections/contests/${contest}/count`, undefined, cast.officer)).body.count
    expect(view).toMatchObject({ method: 'stv', ballots: 6, blank: 1, invalid: 0, quota: 200_000, outcome: { elected: [Ali, Bea], unfilled: 0 } })
    expect(view.names).toMatchObject({ [Ali!]: 'Ali', [Bea!]: 'Bea' })
    expect(view.stages[0].totals).toMatchObject({ [Ali!]: 300_000, [Bea!]: 100_000, [Cal!]: 100_000 })
    const again = await count(contest!)
    const counted = await rows<{ id: string, recount_of: string | null }>('SELECT id, recount_of FROM elections_counts WHERE contest_id = ? ORDER BY created_at, id', contest)
    expect(counted).toEqual([{ id: first.body.countId, recount_of: null }, { id: again.body.countId, recount_of: first.body.countId }])
    expect((await rows('SELECT 1 FROM elections_log WHERE election_id = ? AND action = \'counted\'', e.id)).length).toBe(2)
  })

  it('counts a motion by its threshold', async () => {
    const e = await voting([{ body: { kind: 'motion', title: 'Constitution', motionText: 'That the constitution be amended.', threshold: 'two-thirds' } }])
    await votes(e.id, e.contests[0]!, [['yes'], ['yes'], ['no'], ['abstain']])
    await close()
    await count(e.contests[0]!)
    expect((await req('GET', `/api/elections/contests/${e.contests[0]}/count`, undefined, cast.officer)).body.count.outcome).toEqual({ elected: [], unfilled: 0, carried: true })
  })
})

describe('a tie the rules cannot break (EL-10)', () => {
  it('stops the count, takes a lot entered from the room, and resumes to that outcome; the officer\'s card counts it meanwhile', async () => {
    const e = await voting([{ body: { kind: 'seats', title: 'Chair', method: 'plurality' }, candidates: ['Dee', 'Eli'] }])
    const [contest] = e.contests
    const { Dee, Eli } = e.candidates
    await votes(e.id, contest!, [[Dee!], [Eli!]])
    await close()
    expect((await count(contest!)).body).toEqual({ tieNeeded: { stage: 1, among: [Dee, Eli].sort(), purpose: 'elect' } })
    expect(await rows('SELECT 1 FROM elections_counts WHERE contest_id = ?', contest)).toHaveLength(0)
    expect(await count(contest!)).toMatchObject({ status: 200 })
    expect([await ties(cast.officer), await ties(await someone('Not an official'))]).toEqual([1, 0])
    expect((await req('POST', `/api/elections/contests/${contest}/tie`, { how: 'room', chosen: 'someone-else' }, cast.officer)).body.fields).toHaveProperty('chosen')
    expect((await req('POST', `/api/elections/contests/${contest}/tie`, { how: 'room', chosen: Eli }, cast.officer)).body).toMatchObject({ stage: 1, chosen: Eli })
    expect((await req('POST', `/api/elections/contests/${contest}/tie`, { how: 'app' }, cast.officer)).body.code).toBe('elections.count.no-tie')
    expect(await ties(cast.officer)).toBe(1)
    await count(contest!)
    expect((await req('GET', `/api/elections/contests/${contest}/count`, undefined, cast.officer)).body.count.outcome).toEqual({ elected: [Eli], unfilled: 0 })
    expect(await ties(cast.officer)).toBe(0)
  })

  it('draws the lot in the app from among the tied', async () => {
    const e = await voting([{ body: { kind: 'seats', title: 'Secretary', method: 'plurality' }, candidates: ['Fay', 'Gus'] }])
    const [contest] = e.contests
    await votes(e.id, contest!, [[e.candidates.Fay!], [e.candidates.Gus!]])
    await close()
    const drawn = await req('POST', `/api/elections/contests/${contest}/tie`, { how: 'app' }, cast.officer)
    expect([e.candidates.Fay, e.candidates.Gus]).toContain(drawn.body.chosen)
    expect(await rows('SELECT how FROM elections_tie_draws WHERE contest_id = ?', contest)).toEqual([{ how: 'app' }])
  })
})
