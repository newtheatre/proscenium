// UI/UX pass 3 (PP-35 to PP-38, PP-40, PP-41): the call's shortlist and pitch stages, where each entry
// is in them, where the call is on the plan page, the proposals to decide on the console home, the
// people a proposal named who have no account, and proposals listed under My entries instead of My forms.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { call, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import { account, req as forms } from '../../../forms/tests/integration/stage'
import listGet from '../../server/api/programme-planning/plans/[id]/entries/list.get'
import seasonGet from '../../server/api/programme-planning/seasons/[season]/index.get'
import entryGet from '../../server/api/programme-planning/entries/[entry]/index.get'
import entriesGet from '../../server/api/programme-planning/plans/[id]/entries.get'
import proposalGet from '../../server/api/programme-planning/entries/[entry]/proposal.get'
import toDecideGet from '../../server/api/programme-planning/to-decide.get'
import toDecideCount from '../../server/contributions/core.count/to-decide'
import formsCount from '../../../forms/server/contributions/core.count/mine'
import { season } from './stage'
import { attached, board, decider, entryOf, move, proposed, proposer, readyCalls, stageOf, versionOf } from './calls'

const app = server({
  'GET /api/programme-planning/plans/:id/entries/list': listGet,
  'GET /api/programme-planning/plans/:id/entries': entriesGet,
  'GET /api/programme-planning/seasons/:season': seasonGet,
  'GET /api/programme-planning/entries/:entry': entryGet,
  'GET /api/programme-planning/entries/:entry/proposal': proposalGet,
  'GET /api/programme-planning/to-decide': toDecideGet,
})
const get = async (path: string, actor = decider) => {
  const response = await call(app, 'GET', path, { actor, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
const DAY = 86_400_000

beforeAll(readyCalls)

describe('the call\'s stages on the board (PP-35, PP-36)', () => {
  it('shortlists a proposal, invites it to pitch, shows where it is, and decides it from there', async () => {
    const { id: seasonId } = await season()
    const at = await attached(seasonId)
    const pitched = await proposed(at)
    const returned = await proposed(at)
    const entry = await entryOf(pitched)
    expect((await move(at.formId, pitched, 'shortlist')).status).toBe(200)
    expect((await get(`/api/programme-planning/entries/${entry.id}`)).body.entry).toMatchObject({ stageName: 'Shortlisted', stageKind: 'in_review' })
    expect((await move(at.formId, pitched, 'invite')).status).toBe(200)
    expect((await move(at.formId, returned, 'return', 'Say who directs it.')).status).toBe(200)

    const listed = await get(`/api/programme-planning/plans/${entry.plan_id}/entries/list?view=all`)
    expect(listed.status, JSON.stringify(listed.body)).toBe(200)
    expect(listed.body.rows.map((r: any) => r.stage).sort()).toEqual(['Changes asked for', 'Invited to pitch'])
    const waiting = await get(`/api/programme-planning/plans/${entry.plan_id}/entries/list?view=all&waiting=yes`)
    expect(waiting.body.rows.map((r: any) => r.stageKind)).toEqual(['returned'])
    expect((await get(`/api/programme-planning/plans/${entry.plan_id}/entries/list?view=all&waiting=no`)).body.rows.map((r: any) => r.stage)).toEqual(['Invited to pitch'])
    expect((await get(`/api/programme-planning/plans/${entry.plan_id}/entries`)).body.entries.map((e: any) => e.stageName).sort()).toEqual(['Changes asked for', 'Invited to pitch'])

    expect((await board(decider, entry.plan_id, entry.id, 'accept', await versionOf(entry.plan_id))).status).toBe(200)
    expect(await stageOf(pitched)).toBe('accepted')
  })
})

describe('the call on the plan page and the console home (PP-37, PP-38)', () => {
  it('says where the call is, how many proposals came and how many wait for a decision', async () => {
    const { id: seasonId, slug } = await season()
    const closesAt = Date.now() + 8 * DAY
    const at = await attached(seasonId, { terms: { closesAt } })
    const [first, , third] = [await proposed(at), await proposed(at), await proposed(at)]
    expect((await move(at.formId, third, 'return')).status).toBe(200)
    const page = await get(`/api/programme-planning/seasons/${slug}`)
    expect(page.status, JSON.stringify(page.body)).toBe(200)
    expect(page.body.call).toEqual({ phase: 'open', opensAt: null, closesAt })
    expect(page.body.overview).toMatchObject({ proposals: 3, toDecide: 2 })

    const home = await get('/api/programme-planning/to-decide')
    expect(home.body.seasons).toContainEqual(expect.objectContaining({ seasonSlug: slug, count: 2, closesAt }))
    const before = await inContext(() => toDecideCount.value(decider), decider)
    const entry = await entryOf(first)
    expect((await board(decider, entry.plan_id, entry.id, 'decline', await versionOf(entry.plan_id))).status).toBe(200)
    expect(await inContext(() => toDecideCount.value(decider), decider)).toBe(before - 1)
    // Nobody without the ability to decide is told of them.
    const looker = person([], { name: 'Lou Looker' })
    expect(await inContext(() => toDecideCount.value(looker), looker)).toBe(0)
  })
})

describe('a proposal\'s people and where it is listed (PP-40, PP-41)', () => {
  it('names who the proposal listed with an address no account has verified, and why, leaving out the applicant', async () => {
    const { id: seasonId } = await season()
    const at = await attached(seasonId)
    const tail = newId('adr').slice(-8).toLowerCase()
    const email = async (accountId: string, address: string, verified: boolean) =>
      rows('INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, ?, ?, \'self\', 0)', newId('aem'), accountId, address, verified ? 1 : null)
    const una = person([], { name: 'Una Unconfirmed' })
    await account(una)
    await email(decider.accountId!, `known-${tail}@example.org`, true)
    await email(una.accountId!, `una-${tail}@example.org`, false)
    await email(proposer.accountId!, `pat-${tail}@example.org`, false)
    const team = [
      { 'team-name': 'Pat Proposer', 'team-role': 'Director', 'team-email': `pat-${tail}@example.org` },
      { 'team-name': 'Kit Known', 'team-role': 'Designer', 'team-email': `known-${tail}@example.org` },
      { 'team-name': 'Una Unconfirmed', 'team-role': 'Choreographer', 'team-email': `una-${tail}@example.org` },
      { 'team-name': 'Maya Goldberg', 'team-role': 'Musical director', 'team-email': `maya-${tail}@example.org` },
      { 'team-name': 'Nameless Nell', 'team-role': 'Stage manager' },
    ]
    const entry = await entryOf(await proposed(at, proposer, { team }))
    const read = await get(`/api/programme-planning/entries/${entry.id}/proposal`, person(['programme-planning.entry.view', 'forms.response.read'], { name: 'Rae Reader' }))
    expect(read.body.unmatched).toEqual([{ name: 'Una Unconfirmed', reason: 'unconfirmed' }, { name: 'Maya Goldberg', reason: 'no-account' }])
  })

  it('leaves a proposal out of My forms once it is an entry, while My entries still reads where it is', async () => {
    const { id: seasonId } = await season()
    const at = await attached(seasonId)
    const who = person([], { name: 'Lee Lister' })
    await account(who)
    const before = await inContext(() => formsCount.value(who), who)
    const responseId = await proposed(at, who)
    const mine = await forms('GET', '/api/forms/mine', undefined, who)
    expect(mine.body.sent).toContainEqual(expect.objectContaining({ responseId, elsewhere: true }))
    expect(await inContext(() => formsCount.value(who), who)).toBe(before)
  })
})
