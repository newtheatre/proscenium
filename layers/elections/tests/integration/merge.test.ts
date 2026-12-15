// Part 2, M1 and M2: two accounts merging keep the stronger nomination in a contest and flag a
// double vote for the returning officer. Each step is safe to run twice.
import { beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId, setClock } from '#kit'
import { env, inContext, rows, setModule } from '../../../../tests/integration/helpers'
import { mergeElections, undoMergeElections } from '../../server/merge'

const NOW = Date.parse('2026-12-01T10:00:00Z')
const DAY = 86_400_000

const run = <T>(fn: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => Promise<T>) => inContext(async () => {
  const unit = createUnit()
  const out = await fn(unit.view())
  await unit.commit()
  return out
})
async function account(name: string): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, NOW).run()
  return id
}
async function election(state: string): Promise<{ electionId: string, contestId: string }> {
  const electionId = newId('ele')
  const contestId = newId('elc')
  await env.DB.prepare(`INSERT INTO elections_elections (id, title, state, electorate_refs, nominations_open_at, nominations_close_at, voting_opens_at, voting_closes_at,
      quorum_kind, receipts, results_audience, challenge_for_seconds, created_by, created_at, updated_at) VALUES (?, 'Committee', ?, '["fact:membership.voter"]', ?, ?, ?, ?, 'none', 1, 'members', 0, ?, ?, ?)`)
    .bind(electionId, state, NOW - 10 * DAY, NOW - 3 * DAY, NOW - 2 * DAY, NOW + DAY, await account('Manager'), NOW, NOW).run()
  await env.DB.prepare('INSERT INTO elections_contests (id, election_id, kind, title, method, created_at, updated_at) VALUES (?, ?, \'seats\', \'Chair\', \'stv\', ?, ?)').bind(contestId, electionId, NOW, NOW).run()
  return { electionId, contestId }
}
async function nominate(contestId: string, accountId: string, state: string, at: number): Promise<string> {
  const id = newId('elm')
  await env.DB.prepare('INSERT INTO elections_nominations (id, contest_id, account_id, ballot_name, state, created_at, updated_at) VALUES (?, ?, ?, \'Kim\', ?, ?, ?)').bind(id, contestId, accountId, state, at, at).run()
  return id
}
async function merge(survivorId: string, mergedAccountId: string) {
  const ref = { mergeId: newId('mrg'), survivorId, mergedAccountId }
  await rows('INSERT INTO core_account_merges (id, survivor_id, merged_account_id, started_by, performed_by, performed_at, undo_until) VALUES (?, ?, ?, \'staff\', ?, ?, ?)', ref.mergeId, survivorId, mergedAccountId, survivorId, NOW, NOW + 30 * DAY)
  return ref
}
const logged = (electionId: string) => rows<{ figures: string }>('SELECT figures FROM elections_log WHERE election_id = ? AND action = \'accounts-merged\'', electionId)

beforeAll(async () => {
  setClock(NOW)
  await setModule('elections', true)
})

describe('two accounts merging (M1, M2)', () => {
  it('keeps the more advanced nomination in a contest and withdraws the other, once', async () => {
    const { electionId, contestId } = await election('candidates')
    const [keep, lose] = [await account('Kim'), await account('Kim again')]
    const valid = await nominate(contestId, lose, 'valid', NOW)
    const submitted = await nominate(contestId, keep, 'submitted', NOW - DAY)
    const ref = await merge(keep, lose)
    await run(unit => mergeElections(unit, ref))
    await run(unit => mergeElections(unit, ref))
    const states = await rows<{ id: string, state: string }>('SELECT id, state FROM elections_nominations WHERE contest_id = ? ORDER BY id', contestId)
    expect(Object.fromEntries(states.map(s => [s.id, s.state]))).toEqual({ [valid]: 'valid', [submitted]: 'withdrawn' })
    expect((await logged(electionId)).map(l => JSON.parse(l.figures))).toEqual([{ nominationsWithdrawn: 1 }])
    expect(await run(unit => undoMergeElections(unit, ref))).toEqual({ notRestored: 1, reason: 'elections.nomination-withdrawn' })
  })

  it('keeps both votes in an election not yet final and counts the double vote, once', async () => {
    const { electionId } = await election('voting')
    const [keep, lose] = [await account('Sam'), await account('Sam again')]
    for (const accountId of [keep, lose])
      await env.DB.prepare('INSERT INTO elections_register (id, election_id, account_id, voted, channel) VALUES (?, ?, ?, 1, \'online\')').bind(newId('elv'), electionId, accountId).run()
    const ref = await merge(keep, lose)
    await run(unit => mergeElections(unit, ref))
    await run(unit => mergeElections(unit, ref))
    expect(await rows('SELECT voted FROM elections_register WHERE election_id = ?', electionId)).toEqual([{ voted: 1 }, { voted: 1 }])
    expect((await logged(electionId)).map(l => JSON.parse(l.figures))).toEqual([{ doubleVotes: 1 }])
    expect(await run(unit => undoMergeElections(unit, ref))).toEqual({ notRestored: 0 })
  })
})
