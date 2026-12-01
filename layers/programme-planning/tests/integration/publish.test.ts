// PP-04 to PP-07: an entry accepted into a draft production, placed, moved and removed against the
// board's version, its hard warnings, and the season published in one unit or not at all.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import type { Actor } from '#kit'
import { call, person, rows, server } from '../../../../tests/integration/helpers'
import placementsPost from '../../server/api/programme-planning/plans/[id]/placements.post'
import placementPatch from '../../server/api/programme-planning/plans/[id]/placements/[performance].patch'
import placementDelete from '../../server/api/programme-planning/plans/[id]/placements/[performance].delete'
import decisionPost from '../../server/api/programme-planning/plans/[id]/entries/[entry]/[decision].post'
import publishGet from '../../server/api/programme-planning/plans/[id]/publish.get'
import publishPost from '../../server/api/programme-planning/plans/[id]/publish.post'
import { looker, programmer, req, season, setting, started, venue } from './stage'

const board = server({
  'POST /api/programme-planning/plans/:id/placements': placementsPost,
  'PATCH /api/programme-planning/plans/:id/placements/:performance': placementPatch,
  'DELETE /api/programme-planning/plans/:id/placements/:performance': placementDelete,
  'POST /api/programme-planning/plans/:id/entries/:entry/:decision': decisionPost,
  'GET /api/programme-planning/plans/:id/publish': publishGet,
  'POST /api/programme-planning/plans/:id/publish': publishPost,
})

const HOUR = 3_600_000
// 12 January 2027 is in winter, so London is on UTC.
const JAN_12 = Date.UTC(2027, 0, 12)

async function ask<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(board, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

const version = async (planId: string) => (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version

async function plan() {
  const s = await season()
  const planId = await started(s.slug)
  return { seasonId: s.id, planId, base: `/api/programme-planning/plans/${planId}` }
}

async function accepted(p: { planId: string, base: string }, title: string, minutes = 120): Promise<{ entryId: string, productionId: string }> {
  const added = await req(programmer, 'POST', `${p.base}/entries`, { title, kind: 'own', minutes })
  expect(added.status, JSON.stringify(added.body)).toBe(200)
  const yes = await ask(programmer, 'POST', `${p.base}/entries/${added.body.entryId}/accept`, { version: await version(p.planId) })
  expect(yes.status, JSON.stringify(yes.body)).toBe(200)
  return { entryId: added.body.entryId, productionId: yes.body.productionId }
}

async function placed(p: { planId: string, base: string }, entryId: string, spaceId: string, startsAt: number): Promise<string> {
  const res = await ask(programmer, 'POST', `${p.base}/placements`, { entryId, spaceId, startsAt, version: await version(p.planId) })
  expect(res.status, JSON.stringify(res.body)).toBe(200)
  return res.body.performanceId
}

describe('deciding an entry (PP-07, E3 to E7)', () => {
  it('accepts into one draft production of the season however often it is pressed, and declines or withdraws a candidate', async () => {
    const p = await plan()
    const { entryId, productionId } = await accepted(p, 'The Tempest', 140)
    expect(await rows('SELECT title, state, season_id, running_minutes FROM core_productions WHERE id = ?', productionId)).toEqual([{ title: 'The Tempest', state: 'draft', season_id: p.seasonId, running_minutes: 140 }])
    expect((await ask(programmer, 'POST', `${p.base}/entries/${entryId}/accept`, { version: await version(p.planId) })).body.code).toBe('programme-planning.entry.decided')
    expect(await rows('SELECT id FROM core_productions WHERE title = \'The Tempest\' AND season_id = ?', p.seasonId)).toHaveLength(1)
    const events = await rows<{ name: string }>('SELECT name FROM core_events WHERE name = \'programme-planning.entry.accepted\' AND record_id = ?', entryId)
    expect(events).toHaveLength(1)

    const no = (await req(programmer, 'POST', `${p.base}/entries`, { title: 'Cats', kind: 'visiting' })).body.entryId
    expect((await ask(programmer, 'POST', `${p.base}/entries/${no}/decline`, { version: await version(p.planId) })).status).toBe(200)
    const gone = (await req(programmer, 'POST', `${p.base}/entries`, { title: 'Hair', kind: 'visiting' })).body.entryId
    expect((await ask(programmer, 'POST', `${p.base}/entries/${gone}/withdraw`, { version: await version(p.planId) })).status).toBe(200)
    expect(await rows('SELECT title, state, withdrawn_reason FROM programme_planning_entries WHERE id IN (?, ?) ORDER BY title', no, gone)).toEqual([
      { title: 'Cats', state: 'declined', withdrawn_reason: null }, { title: 'Hair', state: 'withdrawn', withdrawn_reason: 'staff' },
    ])
    expect((await ask(looker, 'POST', `${p.base}/entries/${entryId}/withdraw`, { version: await version(p.planId) })).status).toBe(403)
  })

  it('refuses a person deciding their own entry, and a programmer without the publish ability publishing', async () => {
    const p = await plan()
    const own = (await req(programmer, 'POST', `${p.base}/entries`, { title: 'My Own Play', kind: 'own' })).body.entryId
    await rows('INSERT OR IGNORE INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, \'Pat\', \'self\', ?, ?)', programmer.accountId, Date.now(), Date.now())
    await rows('UPDATE programme_planning_entries SET applicant_account_id = ? WHERE id = ?', programmer.accountId, own)
    expect((await ask(programmer, 'POST', `${p.base}/entries/${own}/accept`, { version: await version(p.planId) })).status).toBe(403)
    const planner = person(['programme-planning.plan.manage'])
    expect((await ask(planner, 'POST', `${p.base}/publish`, { version: await version(p.planId), count: 0 })).status).toBe(403)
  })

  it('refuses a contact or member of an entry deciding it, as it refuses the applicant (PP-07)', async () => {
    const p = await plan()
    const ours = (await req(programmer, 'POST', `${p.base}/entries`, { title: 'Our Company Show', kind: 'visiting' })).body.entryId
    const member = person(['programme-planning.entry.decide', 'programme-planning.plan.manage'])
    await rows('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, \'Mo Member\', \'self\', 0)', member.accountId)
    await rows('INSERT INTO programme_planning_entry_people (entry_id, account_id, role, told, created_at, updated_at) VALUES (?, ?, \'member\', 1, 0, 0)', ours, member.accountId)
    for (const decision of ['accept', 'decline', 'withdraw']) {
      const refused = await ask(member, 'POST', `${p.base}/entries/${ours}/${decision}`, { version: await version(p.planId) })
      expect(refused.status).toBe(403)
      expect(refused.body.code).toBe('programme-planning.entry.on-it')
    }
    expect((await ask(programmer, 'POST', `${p.base}/entries/${ours}/decline`, { version: await version(p.planId) })).status).toBe(200)
  })
})

describe('placing on the board (PP-04, P3, P6 to P8)', () => {
  it('places an accepted entry for its running time, moves it keeping its length, refuses a stale board, and removes it', async () => {
    const p = await plan()
    const hall = await venue('Placing hall')
    const yard = await venue('Placing yard')
    const { entryId } = await accepted(p, 'Macbeth', 90)
    const performanceId = await placed(p, entryId, hall.spaceId, JAN_12 + 19 * HOUR)
    expect(await rows('SELECT state, space_id, starts_at, ends_at FROM core_performances WHERE id = ?', performanceId)).toEqual([{ state: 'draft', space_id: hall.spaceId, starts_at: JAN_12 + 19 * HOUR, ends_at: JAN_12 + 20.5 * HOUR }])

    const stale = await ask(programmer, 'PATCH', `${p.base}/placements/${performanceId}`, { spaceId: yard.spaceId, startsAt: JAN_12 + 14 * HOUR, version: 0 })
    expect([stale.status, stale.body.code, stale.body.reason]).toEqual([409, 'programme-planning.plan.changed', 'Someone else changed the plan just now.'])
    const moved = await ask(programmer, 'PATCH', `${p.base}/placements/${performanceId}`, { spaceId: yard.spaceId, startsAt: JAN_12 + 14 * HOUR, version: await version(p.planId) })
    expect(moved.status, JSON.stringify(moved.body)).toBe(200)
    expect(await rows('SELECT space_id, starts_at, ends_at FROM core_performances WHERE id = ?', performanceId)).toEqual([{ space_id: yard.spaceId, starts_at: JAN_12 + 14 * HOUR, ends_at: JAN_12 + 15.5 * HOUR }])

    expect((await ask(programmer, 'DELETE', `${p.base}/placements/${performanceId}`, { version: await version(p.planId) })).status).toBe(200)
    expect(await rows('SELECT id FROM core_performances WHERE id = ?', performanceId)).toEqual([])
    expect(await rows('SELECT entry_id FROM programme_planning_placements WHERE performance_id = ?', performanceId)).toEqual([])

    const candidate = (await req(programmer, 'POST', `${p.base}/entries`, { title: 'Undecided', kind: 'own', minutes: 60 })).body.entryId
    expect((await ask(programmer, 'POST', `${p.base}/placements`, { entryId: candidate, spaceId: hall.spaceId, startsAt: JAN_12, version: await version(p.planId) })).body.code).toBe('programme-planning.placement.not-accepted')
  })
})

describe('publishing the season (PP-05, PP-06, U1 to U5)', () => {
  it('shows a clash as hard and refuses it, refuses a stale review quoting both counts, then schedules every draft in one go', async () => {
    const p = await plan()
    const hall = await venue('Publishing hall')
    const lear = await accepted(p, 'King Lear', 120)
    const dream = await accepted(p, 'A Midsummer Night\'s Dream', 120)
    const first = await placed(p, lear.entryId, hall.spaceId, JAN_12 + 18 * HOUR)
    const second = await placed(p, dream.entryId, hall.spaceId, JAN_12 + 19 * HOUR)

    const review = await ask(programmer, 'GET', `${p.base}/publish`)
    expect(review.status, JSON.stringify(review.body)).toBe(200)
    expect(review.body.count).toBe(2)
    expect(review.body.drafts.map((d: { performanceId: string, warnings: { kind: string, hard: boolean }[] }) => [d.performanceId, d.warnings.map(w => [w.kind, w.hard])])).toEqual([
      [first, [['space-taken', true]]], [second, [['space-taken', true]]],
    ])
    expect((await ask(programmer, 'POST', `${p.base}/publish`, { version: review.body.version, count: 2 })).body.code).toBe('programme-planning.publish.clashes')

    await ask(programmer, 'PATCH', `${p.base}/placements/${second}`, { spaceId: hall.spaceId, startsAt: JAN_12 + 24 * HOUR + 19 * HOUR, version: await version(p.planId) })
    const clear = (await ask(programmer, 'GET', `${p.base}/publish`)).body
    expect(clear.drafts.flatMap((d: { warnings: unknown[] }) => d.warnings)).toEqual([])
    const stale = await ask(programmer, 'POST', `${p.base}/publish`, { version: clear.version, count: 1 })
    expect([stale.body.code, stale.body.reason]).toEqual(['programme-planning.publish.changed', 'You reviewed 1; there are now 2.'])

    const done = await ask(programmer, 'POST', `${p.base}/publish`, { version: clear.version, count: 2 })
    expect(done.status, JSON.stringify(done.body)).toBe(200)
    expect(done.body.scheduled).toBe(2)
    expect(await rows('SELECT state FROM core_performances WHERE id IN (?, ?)', first, second)).toEqual([{ state: 'scheduled' }, { state: 'scheduled' }])
    expect(await rows('SELECT state FROM programme_planning_plans WHERE id = ?', p.planId)).toEqual([{ state: 'published' }])
    expect(await rows('SELECT name FROM core_events WHERE name = \'programme-planning.plan.published\' AND record_id = ?', p.planId)).toHaveLength(1)
    expect(clear.productions.stay.map((x: { title: string }) => x.title)).toEqual(['A Midsummer Night\'s Dream', 'King Lear'])
    expect((await ask(programmer, 'POST', `${p.base}/publish`, { version: await version(p.planId), count: 0 })).body.code).toBe('programme-planning.publish.nothing')

    const live = await ask(programmer, 'POST', `${p.base}/entries/${lear.entryId}/withdraw`, { version: await version(p.planId) })
    expect(live.body.code).toBe('programme-planning.entry.scheduled')
    expect((await ask(programmer, 'DELETE', `${p.base}/placements/${first}`, { version: await version(p.planId) })).body.code).toBe('programme-planning.placement.scheduled')
  })
  it('says how many people publishing tells, each once, and whether by hand (U2, N1, N5)', async () => {
    const p = await plan()
    const hall = await venue('Telling hall')
    const [one, two] = [await accepted(p, 'Told One'), await accepted(p, 'Told Two')]
    await placed(p, one.entryId, hall.spaceId, JAN_12 + 12 * HOUR)
    await placed(p, two.entryId, hall.spaceId, JAN_12 + 16 * HOUR)
    const [applicant, contact, quiet] = [person([], { name: 'Ada Applicant' }), person([], { name: 'Cy Contact' }), person([], { name: 'Qi Quiet' })]
    for (const a of [applicant, contact, quiet]) await rows('INSERT OR IGNORE INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'self\', 0)', a.accountId, a.name)
    await rows('UPDATE programme_planning_entries SET applicant_account_id = ? WHERE id = ?', applicant.accountId, one.entryId)
    for (const [entryId, accountId, told] of [[one.entryId, contact.accountId, 1], [two.entryId, contact.accountId, 1], [two.entryId, quiet.accountId, 0]] as const)
      await rows('INSERT INTO programme_planning_entry_people (entry_id, account_id, role, told, created_at, updated_at) VALUES (?, ?, \'contact\', ?, 0, 0)', entryId, accountId, told)
    expect((await ask(programmer, 'GET', `${p.base}/publish`)).body.told).toEqual({ people: 2, manual: false })
    await setting('programme-planning.notices.send', 'manual')
    expect((await ask(programmer, 'GET', `${p.base}/publish`)).body.told).toEqual({ people: 2, manual: true })
    await setting('programme-planning.notices.send', 'automatic')
  })
})
