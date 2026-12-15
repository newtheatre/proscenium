// PD-46 (R3-25): leads see who on the team is under 18, on the team, the workspace and the contact sheet,
// and which performances finish after core's latest finish for them. Nobody else sees any of it.
import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { setAccessProvider } from '#kit/access'
import createProduction from '../../../core/server/api/core/productions/index.post'
import addPerformance from '../../../core/server/api/core/productions/[id]/performances/index.post'
import createVenue from '../../../core/server/api/core/venues/index.post'
import { env, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import seed from '../../server/listeners/positions'
import teamGet from '../../server/api/productions/[id]/team/index.get'
import teamPost from '../../server/api/productions/[id]/team/index.post'
import contacts from '../../server/api/productions/[id]/team/contacts.get'
import workspace from '../../server/api/productions/workspace/[slug].get'
import schedule from '../../server/api/productions/[id]/schedule.get'

const handle = server({
  'POST /api/core/productions': createProduction,
  'POST /api/core/productions/:id/performances': addPerformance,
  'POST /api/core/venues': createVenue,
  'GET /api/productions/:id/team': teamGet,
  'POST /api/productions/:id/team': teamPost,
  'GET /api/productions/:id/team/contacts': contacts,
  'GET /api/productions/workspace/:slug': workspace,
  'GET /api/productions/:id/schedule': schedule,
})
const lead = person(['core.production.create', 'core.production.edit', 'core.performance.schedule', 'core.venue.manage', 'productions.team.manage', 'productions.task.view'])

async function req<T = any>(method: string, path: string, body?: object, actor = lead): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(actor), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}
async function account(name: string): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, Date.now()).run()
  return id
}
const turns18 = (accountId: string, on: string) => env.DB.prepare('INSERT INTO core_age_markers (account_id, turns_18_on, source, recorded_by, recorded_at) VALUES (?, ?, \'staff\', ?, ?)').bind(accountId, on, accountId, Date.now()).run()
const position = async (name: string) => (await rows<{ id: string }>('SELECT id FROM productions_positions WHERE name = ? AND archived_at IS NULL', name))[0]!.id
const as = (accountId: string) => person([], { accountId })
const latest = (value: string | null) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit.view(), 'core.under-18.latest-finish', value, { reason: 'test', confirm: true })
  await unit.commit()
})

let n = 0
async function team(): Promise<{ id: string, slug: string, young: string, grown: string }> {
  const { body } = await req('POST', '/api/core/productions', { title: `Under eighteen ${++n}`, kind: 'own' })
  const { id, slug } = (await rows<{ id: string, slug: string }>('SELECT id, slug FROM core_productions WHERE id = ?', body.id))[0]!
  const [young, grown] = [await account('Yan Young'), await account('Gil Grown')]
  await req('POST', `/api/productions/${id}/team`, { accountId: young, positionId: await position('Cast member'), characterName: 'Puck' })
  await req('POST', `/api/productions/${id}/team`, { accountId: grown, positionId: await position('Director') })
  await turns18(young, '2040-01-01')
  return { id, slug, young, grown }
}

beforeAll(async () => {
  setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'productions.team-member': ['productions.team.view', 'productions.task.view'] }) })
  await setModule('productions', true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await seed({ payload: { moduleId: 'productions' } } as never, unit.view())
    await unit.commit()
  })
})
afterAll(async () => {
  await latest(null)
  setAccessProvider(testAccess)
})
beforeEach(() => resetRateLimits())

describe('the Under 18 marker (PD-46)', () => {
  it('shows leads who is under 18 on the team, the workspace and the contact sheet, and nobody else', async () => {
    const p = await team()
    await env.DB.prepare('UPDATE productions_team_members SET share_contact = 1 WHERE production_id = ?').bind(p.id).run()
    expect((await req('GET', `/api/productions/${p.id}/team`)).body.underEighteen).toEqual([p.young])
    expect((await req('GET', `/api/productions/workspace/${p.slug}`)).body.underEighteen).toEqual([p.young])
    expect((await req('GET', `/api/productions/${p.id}/team/contacts`)).body.underEighteen).toEqual([p.young])

    for (const path of [`/api/productions/${p.id}/team`, `/api/productions/workspace/${p.slug}`, `/api/productions/${p.id}/team/contacts`]) {
      const seen = await req('GET', path, undefined, as(p.grown))
      expect(seen.status, path).toBe(200)
      expect(seen.body.underEighteen, path).toEqual([])
    }
  })
})

describe('a late finish on the schedule (PD-46)', () => {
  it('names, to leads, the members under 18 on a performance that ends after the latest finish once it is set', async () => {
    const p = await team()
    const venue = await req('POST', '/api/core/venues', { name: `Under eighteen venue ${n}` })
    const show = (day: number, endHour: number) => req('POST', `/api/core/productions/${p.id}/performances`, {
      venueId: venue.body.venueId, spaceId: venue.body.spaceId, startsAt: Date.UTC(2027, 2, day, 19, 0), endsAt: Date.UTC(2027, 2, day, endHour, 30), capacity: 100,
    })
    expect((await show(3, 21)).status).toBe(200)
    expect((await show(4, 22)).status).toBe(200)
    const read = async (actor = lead) => (await req('GET', `/api/productions/${p.id}/schedule?from=2027-03-01&to=2027-03-31`, undefined, actor)).body.entries
      .map((e: any) => [e.at, e.underEighteen ?? null])

    expect(await read()).toEqual([[Date.UTC(2027, 2, 3, 19, 0), null], [Date.UTC(2027, 2, 4, 19, 0), null]])
    await latest('22:00')
    expect(await read()).toEqual([[Date.UTC(2027, 2, 3, 19, 0), null], [Date.UTC(2027, 2, 4, 19, 0), ['Yan Young']]])
    expect(await read(as(p.grown))).toEqual([[Date.UTC(2027, 2, 3, 19, 0), null], [Date.UTC(2027, 2, 4, 19, 0), null]])
  })
})
