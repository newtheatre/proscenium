// PL-1 to PL-8: starring into My plan, its limit, keeping a device plan, the calendar feed and
// Upcoming, and the daily prune.
import { describe, expect, it } from 'vitest'
import { setClock } from '#kit'
import { inContext, person, rows } from '../../../../tests/integration/helpers'
import feed from '../../server/contributions/core.calendar-feed/plan'
import plansCount from '../../server/contributions/core.count/plans-mine'
import upcoming from '../../server/contributions/core.upcoming/plan'
import prune from '../../server/tasks/prune-plans'
import { director, made, NOV_29, production, req, season, setting, showing, space, stranger, runTask } from './stage'

const HOUR = 3_600_000
/** 12 June 2027, 19:00 in London. */
const EVENING = Date.UTC(2027, 5, 12, 18)

async function announced() {
  const s = await season()
  const id = await made(s.id)
  await req(director, 'PUT', `/api/festival/festivals/${id}/days`, { days: [{ operatingDay: '2027-06-12', label: null, gridFrom: null, gridUntil: null, note: null }] })
  await req(director, 'POST', `/api/festival/festivals/${id}/announce`, {})
  const place = await space('Plan studio')
  const act = await production(s.id, { title: 'Plan act' })
  const show = (hour: number, state?: string) => showing(act.id, place, { startsAt: EVENING + hour * HOUR, endsAt: EVENING + (hour + 1) * HOUR, day: '2027-06-12', state })
  return { ...s, festivalId: id, show }
}

const plan = async (actor: ReturnType<typeof person>, festivalId: string) => (await req(actor, 'GET', `/api/festival/plan/${festivalId}`)).body.performanceIds

describe('starring (PL-1)', () => {
  it('stars and unstars a performance, and starring twice changes nothing', async () => {
    const f = await announced()
    const me = person([])
    const one = await f.show(0)
    expect((await req(me, 'PUT', `/api/festival/plan/${one}`, {})).status).toBe(200)
    expect((await req(me, 'PUT', `/api/festival/plan/${one}`, {})).status).toBe(200)
    expect(await plan(me, f.festivalId)).toEqual([one])
    expect(await plan(stranger, f.festivalId)).toEqual([])
    expect((await req(me, 'DELETE', `/api/festival/plan/${one}`, {})).status).toBe(200)
    expect(await plan(me, f.festivalId)).toEqual([])
  })

  it('refuses a cancelled performance, one in a draft festival and one already over', async () => {
    const f = await announced()
    const me = person([])
    const off = await f.show(1, 'cancelled')
    expect((await req(me, 'PUT', `/api/festival/plan/${off}`, {})).body).toMatchObject({ code: 'festival.not-starrable' })
    const s = await season()
    await made(s.id)
    const draft = await showing((await production(s.id)).id, await space(), { startsAt: EVENING, endsAt: EVENING + HOUR, day: '2027-06-12' })
    expect((await req(me, 'PUT', `/api/festival/plan/${draft}`, {})).status).toBe(409)
    const one = await f.show(2)
    setClock(EVENING + 4 * HOUR)
    expect((await req(me, 'PUT', `/api/festival/plan/${one}`, {})).status).toBe(409)
    setClock(NOV_29)
  })
})

describe('every festival (A1)', () => {
  it('lists each festival a person has starred in, with what is still to come first, and counts them for My account', async () => {
    const [early, later] = [await announced(), await announced()]
    const me = person([])
    const [a, b] = [await later.show(0), await later.show(2)]
    const gone = await early.show(1)
    for (const id of [a, b, gone]) await req(me, 'PUT', `/api/festival/plan/${id}`, {})
    await rows('UPDATE core_performances SET state = \'cancelled\', cancelled_at = 0, cancel_reason_term_id = (SELECT id FROM core_terms LIMIT 1) WHERE id = ?', gone)
    const mine = (await req(me, 'GET', '/api/festival/mine/plans')).body.plans as { festivalId: string, events: number, toCome: number, next: { title: string, startsAt: number } | null }[]
    expect(mine.map(p => [p.festivalId, p.events, p.toCome])).toEqual([[later.festivalId, 2, 2], [early.festivalId, 1, 0]])
    expect(mine[0]!.next).toEqual({ title: 'Plan act', startsAt: EVENING })
    expect(mine[1]).toMatchObject({ slug: early.slug, name: early.name, firstDay: '2027-06-12', lastDay: '2027-06-12', next: null })
    expect(await inContext(() => plansCount.value(me))).toBe(2)
    expect((await req(stranger, 'GET', '/api/festival/mine/plans')).body.plans).toEqual([])
  })
})

describe('the limit (PL-4)', () => {
  it('refuses the star after the limit, naming it', async () => {
    await setting('festival.plan.max-entries', 20)
    const f = await announced()
    const me = person([])
    const shows = await Promise.all(Array.from({ length: 21 }, (_, i) => f.show(i % 5)))
    for (const id of shows.slice(0, 20)) expect((await req(me, 'PUT', `/api/festival/plan/${id}`, {})).status).toBe(200)
    const over = await req(me, 'PUT', `/api/festival/plan/${shows[20]}`, {})
    expect(over.status).toBe(409)
    expect(over.body).toMatchObject({ code: 'festival.plan-full' })
    expect(over.body.reason).toContain('20')
    await setting('festival.plan.max-entries', 200)
  })
})

describe('keeping a device plan (PL-2)', () => {
  it('adds the device plan as a union, leaves out what cannot be starred, and running it twice adds nothing', async () => {
    const f = await announced()
    const me = person([])
    const [a, b, off] = [await f.show(0), await f.show(2), await f.show(3, 'cancelled')]
    await req(me, 'PUT', `/api/festival/plan/${a}`, {})
    const kept = await req(me, 'POST', `/api/festival/plan/${f.festivalId}/keep-device`, { performanceIds: [a, b, off] })
    expect(kept.status, JSON.stringify(kept.body)).toBe(200)
    await req(me, 'POST', `/api/festival/plan/${f.festivalId}/keep-device`, { performanceIds: [a, b, off] })
    expect(await plan(me, f.festivalId)).toEqual([a, b])
    expect(await rows('SELECT came_from FROM festival_plan_entries WHERE account_id = ? ORDER BY came_from', me.accountId)).toEqual([{ came_from: 'device' }, { came_from: 'star' }])
  })
})

describe('the calendar feed and Upcoming (PL-7)', () => {
  it('gives my starred events with public titles, cancelled ones as cancelled', async () => {
    const f = await announced()
    const me = person([])
    const [a, b] = [await f.show(0), await f.show(2)]
    await req(me, 'PUT', `/api/festival/plan/${a}`, {})
    await req(me, 'PUT', `/api/festival/plan/${b}`, {})
    await rows('UPDATE core_performances SET state = \'cancelled\', cancelled_at = 1, cancel_reason_term_id = (SELECT id FROM core_terms LIMIT 1) WHERE id = ?', b)
    const events = await inContext(() => feed.events(me.accountId!, EVENING - HOUR, EVENING + 10 * HOUR))
    expect(events.map(e => [e.key, e.title, e.status])).toEqual([[a, 'Plan act', 'confirmed'], [b, 'Plan act', 'cancelled']])
    const items = await inContext(() => upcoming.items(me, 5))
    expect(items.map(i => [i.id, i.label, i.to])).toEqual([[a, 'festival.upcoming.in-plan', `/festival/${f.slug}/plan`]])
  })
})

describe('retention (PL-8)', () => {
  it('removes plans once the keep-for has passed since the last day', async () => {
    const f = await announced()
    const me = person([])
    const a = await f.show(0)
    await req(me, 'PUT', `/api/festival/plan/${a}`, {})
    const run = () => runTask(prune)
    setClock(Date.UTC(2027, 7, 1, 12))
    await run()
    expect(await rows('SELECT 1 FROM festival_plan_entries WHERE account_id = ?', me.accountId)).toHaveLength(1)
    setClock(Date.UTC(2027, 8, 20, 12))
    await run()
    expect(await rows('SELECT 1 FROM festival_plan_entries WHERE account_id = ?', me.accountId)).toHaveLength(0)
    setClock(NOV_29)
  })
})
