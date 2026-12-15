// Telling acts (PP-20, PP-21, N1 to N6): the first notice lists every slot, a later one only what
// changed or was cancelled, each sent once; changes gather before the job sends them, sending by hand
// stops the job, and an entry with nobody to tell stays owed. An act in a line-up is told its host and place (N7).
import { describe, expect, it } from 'vitest'
import { createUnit, newId } from '#kit'
import type { Actor } from '#kit'
import { call, env, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import noticesGet from '../../server/api/programme-planning/plans/[id]/notices.get'
import noticesPost from '../../server/api/programme-planning/plans/[id]/notices.post'
import lineUpsPost from '../../server/api/programme-planning/plans/[id]/line-ups.post'
import lineUpDelete from '../../server/api/programme-planning/plans/[id]/line-ups/[item].delete'
import sendJob from '../../server/jobs/send-slot-notices'
import changed from '../../server/listeners/performance-changed'
import { NOV_24, production, programmer, req, season, setting, started, venue } from './stage'

const app = server({
  'GET /api/programme-planning/plans/:id/notices': noticesGet,
  'POST /api/programme-planning/plans/:id/notices': noticesPost,
  'POST /api/programme-planning/plans/:id/line-ups': lineUpsPost,
  'DELETE /api/programme-planning/plans/:id/line-ups/:item': lineUpDelete,
})
async function ask(actor: Actor, method: string, path: string, count = 1) {
  const response = await call(app, method, path, { actor, body: method === 'POST' ? { count } : undefined, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
async function lineUp(method: 'POST' | 'DELETE', path: string, body: unknown) {
  const response = await call(app, method, path, { actor: programmer, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
const runJob = (payload: { planId: string, published?: boolean }) => inContext(async () => {
  const unit = createUnit()
  await sendJob(payload, unit.view())
  await unit.commit()
})
const told = (accountId: string) => rows<{ type_key: string }>('SELECT type_key FROM core_notifications WHERE account_id = ? ORDER BY created_at, id', accountId)
const JAN_12 = Date.UTC(2027, 0, 12, 19)
let halls = 0

async function published(applicant: ReturnType<typeof person> | null) {
  if (applicant) await rows('INSERT OR IGNORE INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'self\', 0)', applicant.accountId, applicant.name)
  const s = await season()
  const planId = await started(s.slug)
  const entryId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title: 'Told Act', kind: 'visiting' })).body.entryId as string
  const prod = await production(s.id, { title: 'Told Act' })
  await rows('UPDATE programme_planning_entries SET state = \'accepted\', production_id = ?, applicant_account_id = ? WHERE id = ?', prod, applicant?.accountId ?? null, entryId)
  const place = await venue(`Notice Hall ${++halls}`)
  const performanceId = newId('perf')
  await env.DB.prepare('INSERT INTO core_performances (id, production_id, venue_id, space_id, starts_at, ends_at, operating_day, state, created_at) VALUES (?, ?, ?, ?, ?, ?, \'2027-01-12\', \'scheduled\', 0)').bind(performanceId, prod, place.venueId, place.spaceId, JAN_12, JAN_12 + 5_400_000).run()
  await env.DB.prepare('INSERT INTO programme_planning_placements (performance_id, entry_id, created_at, updated_at) VALUES (?, ?, 0, 0)').bind(performanceId, entryId).run()
  await rows('UPDATE programme_planning_plans SET state = \'published\', published_at = ? WHERE id = ?', NOV_24, planId)
  return { planId, entryId, performanceId }
}

describe('telling acts', () => {
  it('lists every slot first, then only what changed or was cancelled, each once', async () => {
    const act = person([], { name: 'Ari Act' })
    const { planId, entryId, performanceId } = await published(act)
    const preview = await ask(programmer, 'GET', `/api/programme-planning/plans/${planId}/notices`)
    expect(preview.status, JSON.stringify(preview.body)).toBe(200)
    expect(preview.body.notices).toEqual([expect.objectContaining({ entryId, kind: 'slots', recipients: ['Ari Act'], lines: [{ now: expect.stringContaining('Notice Hall'), was: null }] })])

    await runJob({ planId, published: true })
    expect(await told(act.accountId!)).toEqual([{ type_key: 'programme-planning.slots' }])
    expect((await ask(programmer, 'GET', `/api/programme-planning/plans/${planId}/notices`)).body.notices).toEqual([])
    await runJob({ planId, published: true })
    expect(await told(act.accountId!)).toHaveLength(1)

    await rows('UPDATE core_performances SET starts_at = starts_at + 3600000, ends_at = ends_at + 3600000 WHERE id = ?', performanceId)
    await rows('UPDATE programme_planning_placements SET updated_at = ? WHERE performance_id = ?', Date.now(), performanceId)
    const changed = (await ask(programmer, 'GET', `/api/programme-planning/plans/${planId}/notices`)).body.notices
    expect(changed).toEqual([expect.objectContaining({ kind: 'changed', lines: [{ now: expect.any(String), was: expect.any(String) }] })])
    expect(changed[0].lines[0].now).not.toBe(changed[0].lines[0].was)
    // Still gathering: nothing goes yet.
    await runJob({ planId })
    expect(await told(act.accountId!)).toHaveLength(1)
    expect((await ask(programmer, 'POST', `/api/programme-planning/plans/${planId}/notices`)).body).toEqual({ sent: 1 })
    expect((await told(act.accountId!)).at(-1)).toEqual({ type_key: 'programme-planning.slots-changed' })

    await rows('UPDATE core_performances SET state = \'cancelled\', cancelled_at = 1, cancel_reason_term_id = (SELECT id FROM core_terms LIMIT 1) WHERE id = ?', performanceId)
    const cancelled = (await ask(programmer, 'GET', `/api/programme-planning/plans/${planId}/notices`)).body.notices
    expect(cancelled).toEqual([expect.objectContaining({ kind: 'cancelled', lines: [{ now: null, was: expect.stringContaining('Notice Hall') }] })])
    expect((await ask(programmer, 'POST', `/api/programme-planning/plans/${planId}/notices`)).body).toEqual({ sent: 1 })
    expect(await rows('SELECT kind, recipients FROM programme_planning_notices WHERE entry_id = ? ORDER BY created_at, kind', entryId)).toHaveLength(3)
    expect((await ask(programmer, 'GET', `/api/programme-planning/plans/${planId}/notices`)).body.notices).toEqual([])
  })

  it('sends nothing from the job when sending is manual, and keeps an entry with nobody to tell owed', async () => {
    const act = person([], { name: 'Mo Manual' })
    const manual = await published(act)
    await setting('programme-planning.notices.send', 'manual')
    await runJob({ planId: manual.planId, published: true })
    expect(await told(act.accountId!)).toEqual([])
    await setting('programme-planning.notices.send', 'automatic')

    const nobody = await published(null)
    expect((await ask(programmer, 'POST', `/api/programme-planning/plans/${nobody.planId}/notices`)).body.code).toBe('programme-planning.notice.changed')
    expect((await ask(programmer, 'POST', `/api/programme-planning/plans/${nobody.planId}/notices`, 0)).body).toEqual({ sent: 0 })
    expect((await ask(programmer, 'GET', `/api/programme-planning/plans/${nobody.planId}/notices`)).body.notices).toEqual([expect.objectContaining({ recipients: [] })])
  })

  it('gathers from a change core announces, queueing the job once for the plan', async () => {
    const { planId, performanceId } = await published(person([], { name: 'Gil Gathered' }))
    const hear = () => inContext(async () => {
      const unit = createUnit()
      await changed({ name: 'core.performance.moved', payload: { performanceId } } as never, unit.view())
      await unit.commit()
    })
    await hear()
    await hear()
    expect(await rows('SELECT count(*) AS n FROM core_jobs WHERE name = ? AND dedupe_key = ? AND state = \'queued\'', 'programme-planning.send-slot-notices', planId)).toEqual([{ n: 1 }])
    expect((await rows<{ updated_at: number }>('SELECT updated_at FROM programme_planning_placements WHERE performance_id = ?', performanceId))[0]!.updated_at).toBeGreaterThan(0)
  })

  it('tells an act in a line-up the host and its place, and tells it again when its place changes', async () => {
    const act = person([], { name: 'Lin Line-up' })
    await rows('INSERT OR IGNORE INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'self\', 0)', act.accountId, act.name)
    const { planId, performanceId: host } = await published(null)
    const s = (await rows<{ season_id: string }>('SELECT season_id FROM programme_planning_plans WHERE id = ?', planId))[0]!.season_id
    const entryId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title: 'Tap Trio', kind: 'visiting' })).body.entryId as string
    const prod = await production(s, { title: 'Tap Trio' })
    await rows('UPDATE programme_planning_entries SET state = \'accepted\', production_id = ?, applicant_account_id = ? WHERE id = ?', prod, act.accountId, entryId)
    const itemId = newId('lup')
    await rows('INSERT INTO core_performance_line_ups (id, performance_id, production_id, name, announced, sort, created_at, updated_at) VALUES (?, ?, ?, \'Tap Trio\', 1, 0, 0, 0)', itemId, host, prod)
    await rows('INSERT INTO programme_planning_placements (performance_id, entry_id, line_up_item_id, created_at, updated_at) VALUES (?, ?, ?, 0, 0)', host, entryId, itemId)

    const first = (await ask(programmer, 'GET', `/api/programme-planning/plans/${planId}/notices`)).body.notices.find((n: any) => n.entryId === entryId)
    expect(first).toMatchObject({ kind: 'slots', recipients: ['Lin Line-up'] })
    expect(first.lines[0].now).toMatch(/^Number 1 in the line-up of Told Act: .*Notice Hall/)
    await runJob({ planId, published: true })
    expect(await told(act.accountId!)).toEqual([{ type_key: 'programme-planning.slots' }])

    await rows('UPDATE core_performance_line_ups SET sort = 1 WHERE id = ?', itemId)
    await rows('INSERT INTO core_performance_line_ups (id, performance_id, name, announced, sort, created_at, updated_at) VALUES (?, ?, \'Opening act\', 1, 0, 0, 0)', newId('lup'), host)
    const again = (await ask(programmer, 'GET', `/api/programme-planning/plans/${planId}/notices`)).body.notices.find((n: any) => n.entryId === entryId)
    expect(again.kind).toBe('changed')
    expect(again.lines[0].now).toMatch(/^Number 2 in the line-up/)
    expect(again.lines[0].was).toMatch(/^Number 1 in the line-up/)
    await runJob({ planId, published: true })

    const version = (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version
    expect((await lineUp('DELETE', `/api/programme-planning/plans/${planId}/line-ups/${itemId}`, { version })).status).toBe(200)
    const out = (await ask(programmer, 'GET', `/api/programme-planning/plans/${planId}/notices`)).body.notices.find((n: any) => n.entryId === entryId)
    expect(out.kind).toBe('cancelled')
    expect(out.lines).toEqual([{ now: null, was: expect.stringMatching(/^Number 2 in the line-up of Told Act/), out: true }])
    expect(await rows('SELECT count(*) AS n FROM programme_planning_placements WHERE entry_id = ?', entryId)).toEqual([{ n: 1 }])
    await runJob({ planId, published: true })
    expect((await told(act.accountId!)).map(n => n.type_key)).toEqual(['programme-planning.slots', 'programme-planning.slots-changed', 'programme-planning.slots-changed'])
    expect(await rows('SELECT count(*) AS n FROM programme_planning_placements WHERE entry_id = ?', entryId)).toEqual([{ n: 0 }])
    expect((await ask(programmer, 'GET', `/api/programme-planning/plans/${planId}/notices`)).body.notices.find((n: any) => n.entryId === entryId)).toBeUndefined()
  })

  it('takes an act never told out of a line-up at once, and one told and put back is told only what changed', async () => {
    const { planId, performanceId: host } = await published(null)
    const s = (await rows<{ season_id: string }>('SELECT season_id FROM programme_planning_plans WHERE id = ?', planId))[0]!.season_id
    const act = person([], { name: 'Back Again' })
    await rows('INSERT OR IGNORE INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'self\', 0)', act.accountId, act.name)
    const entryId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title: 'Back Again', kind: 'visiting' })).body.entryId as string
    const prod = await production(s, { title: 'Back Again' })
    await rows('UPDATE programme_planning_entries SET state = \'accepted\', production_id = ?, applicant_account_id = ? WHERE id = ?', prod, act.accountId, entryId)
    const version = async () => (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version
    const join = async () => (await lineUp('POST', `/api/programme-planning/plans/${planId}/line-ups`, { entryId, performanceId: host, version: await version() })).body.itemId as string
    const leave = async (item: string) => expect((await lineUp('DELETE', `/api/programme-planning/plans/${planId}/line-ups/${item}`, { version: await version() })).status).toBe(200)

    await leave(await join())
    expect(await rows('SELECT count(*) AS n FROM programme_planning_placements WHERE entry_id = ?', entryId)).toEqual([{ n: 0 }])

    await runJob({ planId, published: true })
    const item = await join()
    await runJob({ planId, published: true })
    await leave(item)
    await join()
    expect(await rows('SELECT count(*) AS n FROM programme_planning_placements WHERE entry_id = ?', entryId)).toEqual([{ n: 1 }])
    expect((await ask(programmer, 'GET', `/api/programme-planning/plans/${planId}/notices`)).body.notices.find((n: any) => n.entryId === entryId)).toBeUndefined()
  })
})
