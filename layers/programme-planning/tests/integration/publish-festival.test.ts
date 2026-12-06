// U3 to U5 at festival scale: a board of more than a hundred drafts across eighty productions
// publishes in one unit, within the statement limit, scheduling every draft and publishing the ready productions.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import type { Actor } from '#kit'
import { call, inContext, rows, server } from '../../../../tests/integration/helpers'
import placementsPost from '../../server/api/programme-planning/plans/[id]/placements.post'
import decisionPost from '../../server/api/programme-planning/plans/[id]/entries/[entry]/[decision].post'
import publishGet from '../../server/api/programme-planning/plans/[id]/publish.get'
import publishPost from '../../server/api/programme-planning/plans/[id]/publish.post'
import { programmer, req, season, started, venue } from './stage'

const board = server({
  'POST /api/programme-planning/plans/:id/placements': placementsPost,
  'POST /api/programme-planning/plans/:id/entries/:entry/:decision': decisionPost,
  'GET /api/programme-planning/plans/:id/publish': publishGet,
  'POST /api/programme-planning/plans/:id/publish': publishPost,
})

const HOUR = 3_600_000
const JAN_12 = Date.UTC(2027, 0, 12)
const PRODUCTIONS = 80
const SHOWS = 104

async function ask<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  // A board this size is built faster than any person could; the publish itself is what is under test.
  resetRateLimits()
  const response = await call(board, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const version = async (planId: string) => (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version

async function category(): Promise<string> {
  await inContext(async () => (await import('../../../core/server/vocabularies/service')).ensureVocabularies())
  return (await rows<{ id: string }>('SELECT id FROM core_terms WHERE vocabulary_key = \'core.production-category\' ORDER BY id LIMIT 1'))[0]!.id
}

describe('publishing a festival-sized board (U3 to U5)', () => {
  it(`schedules ${SHOWS} drafts across ${PRODUCTIONS} productions in one go and publishes the ready productions`, async () => {
    const s = await season()
    const planId = await started(s.slug)
    const base = `/api/programme-planning/plans/${planId}`
    await rows('UPDATE programme_planning_plans SET publish_productions = 1 WHERE id = ?', planId)
    const spaces = [await venue('Festival hall'), await venue('Festival studio'), await venue('Festival tent'), await venue('Festival yard')]
    const entries: { entryId: string, productionId: string }[] = []
    for (let i = 0; i < PRODUCTIONS; i++) {
      resetRateLimits()
      const added = await req(programmer, 'POST', `${base}/entries`, { title: `Fringe show ${i + 1}`, kind: 'visiting', minutes: 60 })
      expect(added.status, JSON.stringify(added.body)).toBe(200)
      const yes = await ask(programmer, 'POST', `${base}/entries/${added.body.entryId}/accept`, { version: await version(planId) })
      expect(yes.status, JSON.stringify(yes.body)).toBe(200)
      entries.push({ entryId: added.body.entryId, productionId: yes.body.productionId })
    }
    const ready = entries.filter((_, i) => i % 2 === 0).map(e => e.productionId)
    const term = await category()
    for (const id of ready) await rows('UPDATE core_productions SET summary = \'A fringe show.\', category_term_id = ?, effects_confirmed_none = 1, advisories_confirmed_none = 1, external_booking_url = \'https://tickets.example/fringe\' WHERE id = ?', term, id)
    const performances: string[] = []
    for (let i = 0; i < SHOWS; i++) {
      const { entryId } = entries[i % PRODUCTIONS]!
      const startsAt = JAN_12 + Math.floor(i / spaces.length) * 24 * HOUR + 19 * HOUR
      const res = await ask(programmer, 'POST', `${base}/placements`, { entryId, spaceId: spaces[i % spaces.length]!.spaceId, startsAt, version: await version(planId) })
      expect(res.status, JSON.stringify(res.body)).toBe(200)
      performances.push(res.body.performanceId)
    }

    const review = (await ask(programmer, 'GET', `${base}/publish`)).body
    expect(review.count).toBe(SHOWS)
    expect(review.productions.publish).toHaveLength(ready.length)
    const done = await ask(programmer, 'POST', `${base}/publish`, { version: review.version, count: SHOWS })
    expect(done.status, JSON.stringify(done.body)).toBe(200)
    expect(done.body.scheduled).toBe(SHOWS)

    const ids = JSON.stringify(performances)
    expect(await rows('SELECT state, count(*) AS n FROM core_performances WHERE id IN (SELECT value FROM json_each(?)) GROUP BY state', ids)).toEqual([{ state: 'scheduled', n: SHOWS }])
    const productions = JSON.stringify(entries.map(e => e.productionId))
    expect(await rows('SELECT count(*) AS n FROM core_productions WHERE id IN (SELECT value FROM json_each(?)) AND first_starts_at IS NOT NULL AND last_ends_at IS NOT NULL', productions)).toEqual([{ n: PRODUCTIONS }])
    // The first production plays twice, a week apart, so its dates span both.
    const twice = performances.filter((_, i) => i % PRODUCTIONS === 0)
    const [firstStart, lastEnd] = [JAN_12 + 19 * HOUR, JAN_12 + Math.floor(PRODUCTIONS / spaces.length) * 24 * HOUR + 20 * HOUR]
    expect(twice).toHaveLength(2)
    expect(await rows('SELECT first_starts_at, last_ends_at FROM core_productions WHERE id = ?', entries[0]!.productionId)).toEqual([{ first_starts_at: firstStart, last_ends_at: lastEnd }])
    expect(await rows('SELECT state, count(*) AS n FROM core_productions WHERE id IN (SELECT value FROM json_each(?)) GROUP BY state ORDER BY state', productions)).toEqual([{ state: 'draft', n: PRODUCTIONS - ready.length }, { state: 'published', n: ready.length }])
    expect(await rows('SELECT count(*) AS n FROM core_events WHERE name = \'core.performance.scheduled\' AND record_id IN (SELECT value FROM json_each(?))', ids)).toEqual([{ n: SHOWS }])
    expect(await rows('SELECT count(*) AS n FROM core_events WHERE name = \'core.production.published\' AND record_id IN (SELECT value FROM json_each(?))', JSON.stringify(ready))).toEqual([{ n: ready.length }])
    expect(await rows('SELECT count(*) AS n FROM core_audit WHERE record_type = \'core.production\' AND action = \'state\' AND record_id IN (SELECT value FROM json_each(?))', JSON.stringify(ready))).toEqual([{ n: ready.length }])
  })
})
