// PL-5 and PL-9: planners told of a change to a starred performance, and the public calendar feed.
import { describe, expect, it } from 'vitest'
import { createUnit, setClock } from '#kit'
import { call, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import feedGet from '../../server/api/festival/public/[slug]/calendar.get'
import listener from '../../server/listeners/tell-planners'
import { tellPlanners } from '../../server/notices'
import { director, made, NOV_29, production, req, season, setting, showing, space } from './stage'

const HOUR = 3_600_000
const feedApp = server({ 'GET /api/festival/public/:slug/calendar': feedGet })

async function announced(days: string[], fields: { startsOn?: string, endsOn?: string } = {}) {
  const s = await season(fields)
  const id = await made(s.id)
  await req(director, 'PUT', `/api/festival/festivals/${id}/days`, { days: days.map(operatingDay => ({ operatingDay, label: null, gridFrom: null, gridUntil: null, note: null })) })
  expect((await req(director, 'POST', `/api/festival/festivals/${id}/announce`, {})).status).toBe(200)
  return { ...s, festivalId: id }
}

const feedOf = async (slug: string) => {
  const response = await call(feedApp, 'GET', `/api/festival/public/${slug}/calendar`)
  return { status: response.status, text: await response.text() }
}

describe('the public feed (PL-9)', () => {
  it('gives each performance in UTC either side of the clock change, cancelled ones as cancelled', async () => {
    const f = await announced(['2027-03-27', '2027-03-28'], { startsOn: '2027-03-20', endsOn: '2027-04-05' })
    const place = await space('Feed hall')
    const act = await production(f.id, { title: 'Feed act' })
    // 19:00 in London on each night: GMT on the 27th, BST from the 28th.
    await showing(act.id, place, { startsAt: Date.UTC(2027, 2, 27, 19), endsAt: Date.UTC(2027, 2, 27, 20), day: '2027-03-27' })
    await showing(act.id, place, { startsAt: Date.UTC(2027, 2, 28, 18), endsAt: Date.UTC(2027, 2, 28, 19), day: '2027-03-28', state: 'cancelled' })
    const { status, text } = await feedOf(f.slug)
    expect(status).toBe(200)
    expect(text).toContain('DTSTART:20270327T190000Z')
    expect(text).toContain('DTSTART:20270328T180000Z')
    expect(text.match(/STATUS:CANCELLED/g)).toHaveLength(1)
    expect(text).toContain('SUMMARY:Feed act')
    expect(text).toContain(`X-WR-CALNAME:${f.name}`)
  })

  it('is not found for a draft festival', async () => {
    const s = await season()
    await made(s.id)
    expect((await feedOf(s.slug)).status).toBe(404)
  })
})

describe('telling planners (PL-5)', () => {
  const EVENING = Date.UTC(2027, 5, 12, 18)

  async function starred(planners: number) {
    const f = await announced(['2027-06-12'])
    const act = await production(f.id, { title: 'Told act' })
    const performanceId = await showing(act.id, await space('Told studio'), { startsAt: EVENING, endsAt: EVENING + HOUR, day: '2027-06-12' })
    const people = Array.from({ length: planners }, () => person([]))
    for (const p of people) await rows('INSERT INTO festival_plan_entries (account_id, performance_id, festival_id, came_from, created_at, updated_at) VALUES (?, ?, ?, \'star\', 0, 0)', p.accountId, performanceId, f.festivalId)
    return { performanceId, people }
  }

  const told = async (performanceId: string) => (await rows('SELECT account_id FROM core_notifications WHERE type_key = \'festival.plan-changed\' AND subject_id = ?', performanceId)).length

  const run = (performanceId: string, after?: string) => inContext(async () => {
    const unit = createUnit()
    const next = await tellPlanners(unit.view(), { performanceId, change: 'rescheduled', after })
    await unit.commit()
    return next
  }, { kind: 'job' })

  it('tells each planner once, in chunks of 90', async () => {
    const { performanceId } = await starred(91)
    const next = await run(performanceId)
    expect(next).toBeTruthy()
    expect(await told(performanceId)).toBe(90)
    expect(await run(performanceId, next!)).toBeNull()
    expect(await told(performanceId)).toBe(91)
    await run(performanceId)
    expect(await told(performanceId)).toBe(91)
  })

  it('tells nobody of a performance already ended, or while the setting is off', async () => {
    const { performanceId } = await starred(2)
    setClock(EVENING + 2 * HOUR)
    expect(await run(performanceId)).toBeNull()
    expect(await told(performanceId)).toBe(0)
    setClock(NOV_29)
    await setting('festival.plan.notify', false)
    await run(performanceId)
    expect(await told(performanceId)).toBe(0)
    await setting('festival.plan.notify', true)
    await run(performanceId)
    expect(await told(performanceId)).toBe(2)
  })

  it('queues the job for a rescheduled, moved or cancelled performance only', async () => {
    const queued: { name: string, payload: unknown }[] = []
    const unit = { enqueue: (name: string, payload: unknown) => queued.push({ name, payload }) }
    for (const name of ['core.performance.rescheduled', 'core.performance.moved', 'core.performance.cancelled', 'core.performance.scheduled'])
      await listener({ id: 'e', name, recordType: null, recordId: null, payload: { performanceId: 'perf_1' }, announcedAt: 0 }, unit as never)
    expect(queued.map(q => (q.payload as { change: string }).change)).toEqual(['rescheduled', 'moved', 'cancelled'])
  })
})
