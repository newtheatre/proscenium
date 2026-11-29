// TT-1 to TT-5: the public timetable, before and after announcement, what appears on it, the
// columns performances fall under, and what is on now and next.
import { describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { rows } from '../../../../tests/integration/helpers'
import { director, made, NOV_29, previewer, production, req, season, setting, showing, space, stranger } from './stage'
import { OTHER } from '../../shared/timetable'

const HOUR = 3_600_000
/** 12 June 2027, 19:00 in London (18:00 UTC). */
const EVENING = Date.UTC(2027, 5, 12, 18)

async function festival() {
  const s = await season()
  const id = await made(s.id)
  await req(director, 'PUT', `/api/festival/festivals/${id}/days`, { days: [{ operatingDay: '2027-06-12', label: 'Opening night', gridFrom: null, gridUntil: null, note: null }] })
  // A day the season's dates later left behind (FS-6): saving refuses one, so it is written directly.
  await rows('INSERT INTO festival_days (festival_id, operating_day, created_at, updated_at) VALUES (?, \'2027-06-25\', 0, 0)', id)
  return { ...s, festivalId: id }
}

const ids = (body: { entries: { id: string }[] }) => body.entries.map(e => e.id)

describe('who sees the timetable (TT-1)', () => {
  it('answers not found to the public before announcement and shows previewers a preview', async () => {
    const f = await festival()
    expect((await req(stranger, 'GET', `/api/festival/public/${f.slug}`)).status).toBe(404)
    const preview = await req(previewer, 'GET', `/api/festival/public/${f.slug}`)
    expect(preview.status, JSON.stringify(preview.body)).toBe(200)
    expect(preview.body).toMatchObject({ preview: true, state: 'draft', name: f.name })
    await req(director, 'POST', `/api/festival/festivals/${f.festivalId}/announce`, {})
    const open = await req(stranger, 'GET', `/api/festival/public/${f.slug}`)
    expect(open.status).toBe(200)
    expect(open.body).toMatchObject({ preview: false, state: 'announced', timeZone: 'Europe/London' })
  })

  it('leaves out a day outside the season, and a season that is not a festival', async () => {
    const f = await festival()
    await req(director, 'POST', `/api/festival/festivals/${f.festivalId}/announce`, {})
    const home = await req(stranger, 'GET', `/api/festival/public/${f.slug}`)
    expect(home.body.days.map((d: { operatingDay: string }) => d.operatingDay)).toEqual(['2027-06-12'])
    expect((await req(stranger, 'GET', `/api/festival/public/${f.slug}/day/2027-06-25`)).status).toBe(404)
    expect((await req(stranger, 'GET', `/api/festival/public/${(await season()).slug}`)).status).toBe(404)
  })
})

describe('what is on it (TT-2, TT-3)', () => {
  it('shows scheduled performances of published productions, never drafts, and cancelled ones while the setting keeps them', async () => {
    const f = await festival()
    await req(director, 'POST', `/api/festival/festivals/${f.festivalId}/announce`, {})
    const studio = await space('Timetable studio')
    const act = await production(f.id, { title: 'Brass Quintet' })
    const draftShow = await production(f.id, { title: 'Draft', state: 'draft' })
    const on = await showing(act.id, studio, { startsAt: EVENING, endsAt: EVENING + HOUR, day: '2027-06-12' })
    await showing(act.id, studio, { startsAt: EVENING + 2 * HOUR, endsAt: EVENING + 3 * HOUR, day: '2027-06-12', state: 'draft' })
    await showing(draftShow.id, studio, { startsAt: EVENING, endsAt: EVENING + HOUR, day: '2027-06-12' })
    const off = await showing(act.id, studio, { startsAt: EVENING + 4 * HOUR, endsAt: EVENING + 5 * HOUR, day: '2027-06-12', state: 'cancelled' })
    const day = await req(stranger, 'GET', `/api/festival/public/${f.slug}/day/2027-06-12`)
    expect(ids(day.body)).toEqual([on, off])
    expect(day.body.entries[1]).toMatchObject({ cancelled: true, title: 'Brass Quintet', column: OTHER })
    await setting('public-site.listing.cancelled-visible', false)
    expect(ids((await req(stranger, 'GET', `/api/festival/public/${f.slug}/day/2027-06-12`)).body)).toEqual([on])
    await setting('public-site.listing.cancelled-visible', true)
  })

  it('puts a performance under its shown column, and a hidden or unlisted space under Other venues', async () => {
    const f = await festival()
    await req(director, 'POST', `/api/festival/festivals/${f.festivalId}/announce`, {})
    const [main, hidden, unlisted] = [await space('Column main'), await space('Column hidden'), await space('Column unlisted')]
    await req(director, 'PUT', `/api/festival/festivals/${f.festivalId}/columns`, { columns: [
      { spaceId: main.spaceId, shortLabel: 'Main', colour: '#1f6feb', shown: true },
      { spaceId: hidden.spaceId, shortLabel: null, colour: null, shown: false },
    ] })
    const act = await production(f.id)
    for (const place of [main, hidden, unlisted]) await showing(act.id, place, { startsAt: EVENING, endsAt: EVENING + HOUR, day: '2027-06-12' })
    const home = await req(stranger, 'GET', `/api/festival/public/${f.slug}`)
    expect(home.body.columns).toEqual([{ id: main.spaceId, label: 'Main', colour: '#1f6feb' }, { id: OTHER, label: '', colour: null }])
    const day = await req(stranger, 'GET', `/api/festival/public/${f.slug}/day/2027-06-12`)
    expect(day.body.entries.map((e: { column: string }) => e.column).sort()).toEqual([main.spaceId, OTHER, OTHER].sort())
  })
})

describe('now and next (TT-5)', () => {
  it('lists what is on from doors and what starts within the window, by column', async () => {
    const f = await festival()
    await req(director, 'POST', `/api/festival/festivals/${f.festivalId}/announce`, {})
    const studio = await space('Now studio')
    await req(director, 'PUT', `/api/festival/festivals/${f.festivalId}/columns`, { columns: [{ spaceId: studio.spaceId, shortLabel: null, colour: null, shown: true }] })
    const act = await production(f.id)
    const now = await showing(act.id, studio, { startsAt: EVENING + 0.1 * HOUR, doorsAt: EVENING - 0.2 * HOUR, endsAt: EVENING + 0.5 * HOUR, day: '2027-06-12' })
    const next = await showing(act.id, studio, { startsAt: EVENING + 0.75 * HOUR, endsAt: EVENING + 1.25 * HOUR, day: '2027-06-12' })
    await showing(act.id, studio, { startsAt: EVENING + 2 * HOUR, endsAt: EVENING + 3 * HOUR, day: '2027-06-12' })
    setClock(EVENING)
    const res = await req(stranger, 'GET', `/api/festival/public/${f.slug}/now`)
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    expect(res.body.columns.map((c: { column: { id: string }, now: { id: string }[], next: { id: string }[] }) => [c.column.id, c.now.map(e => e.id), c.next.map(e => e.id)]))
      .toEqual([[studio.spaceId, [now], [next]]])
    setClock(NOV_29)
  })
})

describe('what a day says for its filters (TT-6, TT-7)', () => {
  it('gives each performance its published collections, access, public line-up and how to get in', async () => {
    const f = await festival()
    await req(director, 'POST', `/api/festival/festivals/${f.festivalId}/announce`, {})
    const studio = await space('Filter studio')
    const act = await production(f.id, { title: 'Filter act' })
    const elsewhere = await showing(act.id, studio, { startsAt: EVENING, endsAt: EVENING + HOUR, day: '2027-06-12' })
    const off = await showing(act.id, studio, { startsAt: EVENING + 2 * HOUR, endsAt: EVENING + 3 * HOUR, day: '2027-06-12', state: 'cancelled' })
    await rows('UPDATE core_performances SET external_booking_url = \'https://tickets.example.org/act\' WHERE id = ?', elsewhere)
    const collection = newId('cln')
    await rows('INSERT INTO core_collections (id, slug, name, colour, state, sort, created_at) VALUES (?, ?, \'Family\', \'#336699\', \'published\', 0, 0)', collection, collection)
    await rows('INSERT INTO core_collection_productions (collection_id, production_id, sort) VALUES (?, ?, 0)', collection, act.id)
    await rows('INSERT INTO core_performance_line_ups (id, performance_id, name, announced, sort, created_at, updated_at) VALUES (?, ?, \'Jo Horn\', 1, 0, 0, 0), (?, ?, \'Secret guest\', 0, 1, 0, 0)', newId('lup'), elsewhere, newId('lup'), elsewhere)
    const day = await req(stranger, 'GET', `/api/festival/public/${f.slug}/day/2027-06-12`)
    expect(day.status, JSON.stringify(day.body)).toBe(200)
    const [first, second] = day.body.entries
    expect(first).toMatchObject({ id: elsewhere, getIn: 'elsewhere', lineUp: ['Jo Horn'], collections: [{ id: collection, name: 'Family' }], access: [] })
    expect(second).toMatchObject({ id: off, getIn: null })
  })
})
