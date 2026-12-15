// FE-01, FE-12, FE-13 and rules FS-1 to FS-6: making a season a festival, its days and columns,
// and announcing, withdrawing, archiving and bringing it back.
import { describe, expect, it } from 'vitest'
import { setClock } from '#kit'
import { deliver, inContext, rows } from '../../../../tests/integration/helpers'
import { publicWordingFor } from '../../../core/server/programme/wording'
import openTimetables from '../../server/tasks/open-timetables'
import daysOutside from '../../server/contributions/core.health-check/days-outside-season'
import noColumns from '../../server/contributions/core.health-check/no-columns'
import runningToday from '../../server/contributions/core.count/running-today'
import { day, director, made, NOV_29, previewer, production, req, season, seasons, setting, showing, space, state, stranger, withDays, runTask } from './stage'

const events = async (id: string, name: string) => (await rows('SELECT id FROM core_events WHERE record_id = ? AND name = ?', id, name)).length

describe('making a season a festival (FE-01, FS-1)', () => {
  it('makes one draft festival per season and refuses a second', async () => {
    const s = await season()
    const id = await made(s.id)
    const page = await req(director, 'GET', `/api/festival/festivals/${id}`)
    expect(page.status, JSON.stringify(page.body)).toBe(200)
    expect(page.body).toMatchObject({ id, state: 'draft', opens: 'with-plan', announcedAt: null, season: { id: s.id }, days: [], may: { manage: true } })
    const again = await req(director, 'POST', '/api/festival/festivals', { seasonId: s.id })
    expect(again.status).toBe(409)
    expect(again.body.code).toBe('festival.already')
    expect(await rows('SELECT id FROM festival_festivals WHERE season_id = ?', s.id)).toHaveLength(1)
  })

  it('refuses an archived season and someone without the ability', async () => {
    expect((await req(director, 'POST', '/api/festival/festivals', { seasonId: (await season({ state: 'archived' })).id })).body.code).toBe('festival.season-archived')
    expect((await req(stranger, 'POST', '/api/festival/festivals', { seasonId: (await season()).id })).status).toBe(403)
  })

  it('lists festivals and the seasons that may become one', async () => {
    const plain = await season()
    const { id, seasonId } = await withDays(['2027-06-12'])
    const list = await req(director, 'GET', '/api/festival/festivals')
    const find = (sid: string) => list.body.items.find((i: { season: { id: string } }) => i.season.id === sid)
    expect(find(plain.id)).toMatchObject({ festival: null, mayCreate: true })
    expect(find(seasonId)).toMatchObject({ festival: { id, state: 'draft', days: 1, firstDay: '2027-06-12', lastDay: '2027-06-12' }, mayCreate: false })
    const looking = await req(previewer, 'GET', '/api/festival/festivals')
    expect(looking.body.items.every((i: { festival: unknown, mayCreate: boolean }) => i.festival && !i.mayCreate)).toBe(true)
  })

  it('puts a festival on today first, badged running, and one whose days have gone as over; the home card counts it once announced', async () => {
    const on = await withDays(['2027-06-13', '2027-06-14'])
    const gone = await withDays(['2027-06-11'])
    setClock(Date.UTC(2027, 5, 14, 10))
    const before = await inContext(() => runningToday.value())
    const list = (await req(director, 'GET', '/api/festival/festivals')).body.items as { season: { id: string }, festival: { running: boolean, over: boolean } | null }[]
    const find = (sid: string) => list.find(i => i.season.id === sid)?.festival
    expect(find(on.seasonId)).toMatchObject({ running: true, over: false })
    expect(find(gone.seasonId)).toMatchObject({ running: false, over: true })
    expect(list[0]!.festival?.running).toBe(true)
    expect(await inContext(() => runningToday.value())).toBe(before)
    await rows('UPDATE festival_festivals SET state = \'announced\' WHERE id = ?', on.id)
    expect(await inContext(() => runningToday.value())).toBe(before + 1)
    setClock(NOV_29)
  })

  it('switches off a festival never announced, and keeps one that was', async () => {
    const { id, seasonId } = await withDays(['2027-06-12'])
    expect((await req(director, 'DELETE', `/api/festival/festivals/${id}`, {})).status).toBe(200)
    expect(await rows('SELECT id FROM festival_festivals WHERE season_id = ?', seasonId)).toHaveLength(0)
    expect(await rows('SELECT operating_day FROM festival_days WHERE festival_id = ?', id)).toHaveLength(0)
    const kept = await withDays(['2027-06-12'])
    await req(director, 'POST', `/api/festival/festivals/${kept.id}/announce`, {})
    await req(director, 'POST', `/api/festival/festivals/${kept.id}/withdraw`, {})
    expect((await req(director, 'DELETE', `/api/festival/festivals/${kept.id}`, {})).body.code).toBe('festival.was-announced')
  })

  it('lets a previewer read a festival but not change it', async () => {
    const { id } = await withDays(['2027-06-12'])
    const page = await req(previewer, 'GET', `/api/festival/festivals/${id}`)
    expect(page.status).toBe(200)
    expect(page.body.may.manage).toBe(false)
    expect((await req(previewer, 'PATCH', `/api/festival/festivals/${id}`, { wordEvent: 'act' })).status).toBe(403)
  })
})

describe('days (FE-01, FS-6)', () => {
  it('keeps days inside the season and refuses one outside', async () => {
    const s = await season({ startsOn: '2027-06-10', endsOn: '2027-06-12' })
    const id = await made(s.id)
    const ok = await req(director, 'PUT', `/api/festival/festivals/${id}/days`, { days: [day('2027-06-11', { label: 'Opening night', gridFrom: 600, gridUntil: 1500, note: 'Free entry all day' }), day('2027-06-12')] })
    expect(ok.status, JSON.stringify(ok.body)).toBe(200)
    const outside = await req(director, 'PUT', `/api/festival/festivals/${id}/days`, { days: [day('2027-06-13')] })
    expect(outside.status).toBe(422)
    expect(outside.body.code).toBe('festival.day-outside-season')
    expect((await req(director, 'PUT', `/api/festival/festivals/${id}/days`, { days: [day('2027-06-11'), day('2027-06-11')] })).body.code).toBe('festival.day-repeated')
    expect((await req(director, 'PUT', `/api/festival/festivals/${id}/days`, { days: [day('2027-06-11', { gridFrom: 600, gridUntil: 500 })] })).status).toBe(422)
    const page = await req(director, 'GET', `/api/festival/festivals/${id}`)
    expect(page.body.days).toEqual([
      { operatingDay: '2027-06-11', label: 'Opening night', gridFrom: 600, gridUntil: 1500, note: 'Free entry all day' },
      { operatingDay: '2027-06-12', label: null, gridFrom: null, gridUntil: null, note: null },
    ])
  })

  it('warns of a day the season\'s dates have left behind', async () => {
    const { seasonId } = await withDays(['2027-06-19'])
    await rows('UPDATE core_seasons SET ends_on = \'2027-06-18\' WHERE id = ?', seasonId)
    const result = await inContext(() => daysOutside.check())
    expect(result.state).toBe('warning')
    expect(result.sentence).toContain('2027-06-19')
    await rows('UPDATE core_seasons SET ends_on = \'2027-06-20\' WHERE id = ?', seasonId)
  })
})

describe('timetable columns (FE-12)', () => {
  it('keeps the columns in the order given, with their labels and colours', async () => {
    const { id } = await withDays(['2027-06-12'])
    const a = await space('Column venue A')
    const b = await space('Column venue B')
    const saved = await req(director, 'PUT', `/api/festival/festivals/${id}/columns`, { columns: [
      { spaceId: b.spaceId, shortLabel: 'Studio', colour: '#1f6feb', shown: true },
      { spaceId: a.spaceId, shortLabel: null, colour: null, shown: false },
    ] })
    expect(saved.status, JSON.stringify(saved.body)).toBe(200)
    const page = await req(director, 'GET', `/api/festival/festivals/${id}`)
    expect(page.body.columns.map((c: { spaceId: string, sort: number, shown: boolean, shortLabel: string | null, saved: boolean }) => [c.spaceId, c.sort, c.shown, c.shortLabel, c.saved]))
      .toEqual([[b.spaceId, 0, true, 'Studio', true], [a.spaceId, 1, false, null, true]])
    expect((await req(director, 'PUT', `/api/festival/festivals/${id}/columns`, { columns: [{ spaceId: b.spaceId, shortLabel: null, colour: 'red', shown: true }] })).status).toBe(422)
  })

  it('warns of an announced festival showing no column', async () => {
    const { id } = await withDays(['2027-06-12'])
    expect((await req(director, 'POST', `/api/festival/festivals/${id}/announce`, {})).status).toBe(200)
    const result = await inContext(() => noColumns.check())
    expect(result.state).toBe('warning')
  })
})

describe('announcing (FE-13, FS-2)', () => {
  it('refuses an unpublished season or a festival with no days', async () => {
    const draft = await withDays(['2027-06-12'], { state: 'draft' })
    expect((await req(director, 'POST', `/api/festival/festivals/${draft.id}/announce`, {})).body.code).toBe('festival.season-not-published')
    const empty = await made((await season()).id)
    expect((await req(director, 'POST', `/api/festival/festivals/${empty}/announce`, {})).body.code).toBe('festival.no-days')
  })

  it('announces by hand once, setting when it went public', async () => {
    const { id } = await withDays(['2027-06-12'])
    const res = await req(director, 'POST', `/api/festival/festivals/${id}/announce`, {})
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    expect((await rows('SELECT state, announced_at FROM festival_festivals WHERE id = ?', id))[0]).toEqual({ state: 'announced', announced_at: NOV_29 })
    expect(await events(id, 'festival.festival.announced')).toBe(1)
    expect((await req(director, 'POST', `/api/festival/festivals/${id}/announce`, {})).status).toBe(409)
  })

  it('opens an at-time festival once its time passes, and only once', async () => {
    const { id } = await withDays(['2027-06-12'])
    expect((await req(director, 'PATCH', `/api/festival/festivals/${id}`, { opens: 'at-time', opensAt: null })).body.code).toBe('festival.opens-at-needed')
    expect((await req(director, 'PATCH', `/api/festival/festivals/${id}`, { opens: 'at-time', opensAt: NOV_29 + 60_000 })).status).toBe(200)
    const run = () => runTask(openTimetables)
    await run()
    expect(await state(id)).toBe('draft')
    setClock(NOV_29 + 120_000)
    await run()
    await run()
    expect(await state(id)).toBe('announced')
    expect(await events(id, 'festival.festival.announced')).toBe(1)
    setClock(NOV_29)
  })
  it('announces a with-plan festival once its season\'s programme is published, and only once', async () => {
    const { id, seasonId } = await withDays(['2027-06-12'])
    const by = await withDays(['2027-06-13'])
    await req(director, 'PATCH', `/api/festival/festivals/${by.id}`, { opens: 'manual' })
    const published = (season: string) => runTask(async (unit) => {
      unit.announce('programme-planning.plan.published', { planId: 'pp-plan-festival', seasonId: season, scheduledCount: 1 }, { record: ['programme-planning.plan', 'pp-plan-festival'] })
    })
    await published(seasonId)
    await published(by.seasonId)
    await deliver()
    expect(await state(id)).toBe('announced')
    expect(await state(by.id)).toBe('draft')
    await published(seasonId)
    await deliver()
    expect(await events(id, 'festival.festival.announced')).toBe(1)
  })

  it('announces a with-plan festival when its season is published after its programme', async () => {
    const early = await withDays(['2027-06-12'], { state: 'draft' })
    const empty = await withDays(['2027-06-13'], { state: 'draft' })
    const act = await production(early.seasonId)
    await showing(act.id, await space(), { startsAt: Date.UTC(2027, 5, 12, 18), endsAt: Date.UTC(2027, 5, 12, 19), day: '2027-06-12' })
    await runTask(async (unit) => {
      unit.announce('programme-planning.plan.published', { planId: 'pp-plan-early', seasonId: early.seasonId, scheduledCount: 1 }, { record: ['programme-planning.plan', 'pp-plan-early'] })
    })
    await deliver()
    expect(await state(early.id)).toBe('draft')
    for (const s of [early.seasonId, empty.seasonId]) expect((await req(seasons, 'POST', `/api/core/seasons/${s}/state`, { to: 'published' })).status).toBe(200)
    await deliver()
    expect(await state(early.id)).toBe('announced')
    expect(await state(empty.id)).toBe('draft')
    expect(await events(early.id, 'festival.festival.announced')).toBe(1)
  })

  it('leaves a with-plan festival in draft when its programme is published with no days', async () => {
    const s = await season()
    const id = await made(s.id)
    await runTask(async (unit) => {
      unit.announce('programme-planning.plan.published', { planId: 'pp-plan-empty', seasonId: s.id, scheduledCount: 0 }, { record: ['programme-planning.plan', 'pp-plan-empty'] })
    })
    await deliver()
    expect(await state(id)).toBe('draft')
  })
})

describe('withdrawing, archiving and bringing back (FS-3 to FS-5)', () => {
  it('withdraws before the first day and refuses once it has begun', async () => {
    const { id } = await withDays(['2027-06-12', '2027-06-13'])
    await req(director, 'POST', `/api/festival/festivals/${id}/announce`, {})
    expect((await req(director, 'POST', `/api/festival/festivals/${id}/withdraw`, {})).status).toBe(200)
    expect((await rows('SELECT state, announced_at FROM festival_festivals WHERE id = ?', id))[0]).toEqual({ state: 'draft', announced_at: NOV_29 })
    await req(director, 'POST', `/api/festival/festivals/${id}/announce`, {})
    setClock(Date.UTC(2027, 5, 12, 10))
    const late = await req(director, 'POST', `/api/festival/festivals/${id}/withdraw`, {})
    expect(late.body.code).toBe('festival.started')
    setClock(NOV_29)
  })

  it('archives by hand only once over', async () => {
    const { id } = await withDays(['2027-06-12'])
    await req(director, 'POST', `/api/festival/festivals/${id}/announce`, {})
    expect((await req(director, 'POST', `/api/festival/festivals/${id}/archive`, {})).body.code).toBe('festival.not-over')
    setClock(Date.UTC(2027, 5, 14, 12))
    expect((await req(director, 'POST', `/api/festival/festivals/${id}/archive`, {})).status).toBe(200)
    expect(await state(id)).toBe('archived')
    expect(await events(id, 'festival.festival.archived')).toBe(1)
    expect((await req(director, 'POST', `/api/festival/festivals/${id}/restore`, {})).status).toBe(200)
    expect(await state(id)).toBe('announced')
    setClock(NOV_29)
  })

  it('archives with its season, and is not brought back while the season stays archived', async () => {
    const { id, seasonId } = await withDays(['2027-06-12'])
    await req(director, 'POST', `/api/festival/festivals/${id}/announce`, {})
    expect((await req(seasons, 'POST', `/api/core/seasons/${seasonId}/state`, { to: 'archived' })).status).toBe(200)
    await deliver()
    expect(await state(id)).toBe('archived')
    expect((await req(director, 'POST', `/api/festival/festivals/${id}/restore`, {})).body.code).toBe('festival.season-archived')
  })
})

describe('the festival\'s words (TT-9)', () => {
  it('gives the season its words once announced, from the row or the settings', async () => {
    const { id, seasonId } = await withDays(['2027-06-12'])
    expect(await inContext(() => publicWordingFor(seasonId))).toBeNull()
    await req(director, 'PATCH', `/api/festival/festivals/${id}`, { wordEvent: 'act', wordEvents: '' })
    await req(director, 'POST', `/api/festival/festivals/${id}/announce`, {})
    await setting('festival.wording.events', 'happenings')
    expect(await inContext(() => publicWordingFor(seasonId))).toEqual({ production: 'act', productions: 'happenings', season: 'festival' })
    await setting('festival.wording.events', 'events')
  })
})
