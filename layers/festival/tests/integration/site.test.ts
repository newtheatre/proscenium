// FE-35 to FE-38, TT-10 to TT-13: the festival site's current festival, its front page, menu and
// production address while the shape is `festival`, a venue's events, and the past festivals.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { call, inContext, keptOff, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import currentGet from '../../server/api/festival/public/site/current.get'
import pastGet from '../../server/api/festival/public/site/past.get'
import shapeNotesGet from '../../server/api/festival/site/shape-notes.get'
import venueGet from '../../server/api/festival/public/site/venues/[id].get'
import shapeGet from '../../../public-site/server/api/public-site/shape.get'
import venuesGet from '../../../public-site/server/api/public-site/venues/index.get'
import { productionBase, sectionsFor } from '../../../public-site/server/shape'
import { production, setting, showing, space, withDays } from './stage'

const app = server({
  'GET /api/festival/public/site/current': currentGet,
  'GET /api/festival/public/site/past': pastGet,
  'GET /api/festival/site/shape-notes': shapeNotesGet,
  'GET /api/festival/public/site/venues/:id': venueGet,
  'GET /api/public-site/shape': shapeGet,
  'GET /api/public-site/venues': venuesGet,
})
const DAY = 86_400_000
const at = (date: string, hour = 12) => Date.parse(`${date}T${String(hour).padStart(2, '0')}:00:00Z`)

async function get<T = any>(path: string): Promise<T> {
  const response = await call(app, 'GET', path, { headers: { 'idempotency-key': newId('req') } })
  expect(response.status).toBe(200)
  return await response.json() as T
}

async function announced(days: string[], startsOn: string, endsOn: string) {
  const f = await withDays(days, { startsOn, endsOn })
  await rows('UPDATE festival_festivals SET state = \'announced\', announced_at = 1 WHERE id = ?', f.id)
  const [s] = await rows<{ slug: string, name: string }>('SELECT slug, name FROM core_seasons WHERE id = ?', f.seasonId)
  return { ...f, slug: s!.slug, name: s!.name }
}

let summer: Awaited<ReturnType<typeof announced>>
let winter: Awaited<ReturnType<typeof announced>>
let venue: { venueId: string, spaceId: string }
let quiet: { venueId: string, spaceId: string }
const marksOf = async (venueId: string) => (await get('/api/public-site/venues')).venues.find((v: { id: string }) => v.id === venueId)?.marks

beforeAll(async () => {
  await setModule('public-site', true)
  summer = await announced(['2040-06-01', '2040-06-02'], '2040-06-01', '2040-06-02')
  winter = await announced(['2041-01-10'], '2041-01-10', '2041-01-10')
  venue = await space('Site venue')
  quiet = await space('Quiet venue')
  const act = await production(summer.seasonId, { title: 'Site act' })
  await showing(act.id, venue, { startsAt: at('2040-06-02', 14), endsAt: at('2040-06-02', 15), day: '2040-06-02' })
})

afterAll(async () => {
  await setting('festival.site.shape', 'theatre')
  setClock(Date.UTC(2026, 10, 29, 12))
})

describe('the current festival (TT-10)', () => {
  it('is the one running today, else the next to start, else the one that ended last', async () => {
    setClock(at('2040-06-01'))
    expect((await get('/api/festival/public/site/current')).festival).toMatchObject({ slug: summer.slug, firstDay: '2040-06-01', lastDay: '2040-06-02' })
    setClock(at('2040-12-01'))
    expect((await get('/api/festival/public/site/current')).festival.slug).toBe(winter.slug)
    setClock(at('2041-01-11') + 400 * DAY)
    expect((await get('/api/festival/public/site/current')).festival.slug).toBe(winter.slug)
    const past = (await get('/api/festival/public/site/past')).festivals.map((f: { slug: string }) => f.slug)
    expect(past.indexOf(winter.slug)).toBeLessThan(past.indexOf(summer.slug))
  })
})

describe('the shape\'s confirmation (TT-13)', () => {
  it('names the front page each shape puts before the public, to someone who may change it', async () => {
    const notes = async (actor = person(['festival.settings.manage'])) => call(app, 'GET', '/api/festival/site/shape-notes', { actor })
    setClock(at('2040-06-01'))
    expect((await (await notes()).json()).notes).toEqual({
      theatre: 'The public will see the theatre\'s own front page.',
      festival: `The public will see ${summer.name}'s home as the front page.`,
    })
    expect((await notes(person([]))).status).toBe(403)
  })
})

describe('the festival site (FE-35 to FE-37)', () => {
  it.skipIf(keptOff('public-site'))('takes the front page, the menu and production addresses only while the shape is festival', async () => {
    setClock(at('2040-06-01'))
    await setting('festival.site.shape', 'theatre')
    expect(await get('/api/public-site/shape')).toMatchObject({ frontPage: null, productionBase: null })
    expect((await get('/api/festival/public/site/current')).shape).toBe('theatre')
    expect((await get(`/api/festival/public/site/venues/${venue.venueId}`)).festival).toBeNull()
    expect(await marksOf(venue.venueId)).toEqual([])

    await setting('festival.site.shape', 'festival')
    const shape = await get('/api/public-site/shape')
    expect(shape.frontPage).toBe('FestivalSiteFront')
    expect(shape.productionBase).toBe('events')
    expect(shape.menu.slice(0, 2).map((m: { to: string }) => m.to)).toEqual(['/events', '/venues'])
    expect(shape.footer.map((m: { to: string }) => m.to)).toContain('/festival')
    expect(await inContext(() => productionBase())).toBe('events')

    const sections = await inContext(() => sectionsFor('public-site.venue-section', venue.venueId))
    expect(sections.map(s => s.component)).toContain('FestivalVenueEvents')
    const events = await get(`/api/festival/public/site/venues/${venue.venueId}`)
    expect(events.festival.slug).toBe(summer.slug)
    expect(events.days.map((d: { day: string, entries: { title: string }[] }) => [d.day, d.entries.map(e => e.title)])).toEqual([['2040-06-02', ['Site act']]])
    expect(await marksOf(venue.venueId)).toEqual([{ key: 'festival.site.venue-mark', params: { festival: summer.name } }])
    expect(await marksOf(quiet.venueId)).toEqual([])

    await setting('festival.site.shape', 'theatre')
    expect((await get('/api/public-site/shape')).productionBase).toBeNull()
  })
})
