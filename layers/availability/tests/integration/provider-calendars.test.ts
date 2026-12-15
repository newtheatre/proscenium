// AV-31 (I1, I2, I3, I5): Google and Microsoft calendars through Identity's consent. Offered only while
// switched on and set up; reconnecting replaces; busy only; a rotated token kept; a withdrawn consent
// breaks at once; disconnect and erasure withdraw the consent after the fact (T-AV-32, T-AV-34, T-AV-35).
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { changeSetting, createUnit, isRefusal, newId, openSpecial, sealSpecial, setClock, type Actor, type UnitView } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { call, inContext, person, rows, saveKey, server, setModule } from '../../../../tests/integration/helpers'
import { crew } from '../../../../tests/fixtures/modules/crewcall/server/contributions/core.person-busy/crewcall'
import list from '../../server/api/availability/calendars/index.get'
import disconnectPost from '../../server/api/availability/calendars/[id]/disconnect.post'
import consent from '../../server/contributions/core.calendar-consent/calendars'
import revoke from '../../server/jobs/revoke-calendar'
import { refreshJob } from '../../server/calendars'
import { eraseAccount } from '../../../core/server/identity/erasure'

const app = server({
  'GET /api/availability/calendars': list,
  'POST /api/availability/calendars/:id/disconnect': disconnectPost,
})

const NOV_24 = Date.UTC(2026, 10, 24, 9)
const DAY = 86_400_000
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token'
const FREEBUSY = 'https://www.googleapis.com/calendar/v3/freeBusy'
const REVOKE = 'https://oauth2.googleapis.com/revoke'
const TENANT = '6f1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b'
const MS_TOKEN = `https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/token`
const GRAPH = 'https://graph.microsoft.com/v1.0/me/calendarView'

interface Seen { url: string, method: string, body: string, headers: Headers }
let seen: Seen[] = []
let answer: (s: Seen) => Response

async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

const run = <T>(fn: (unit: UnitView) => Promise<T> | T) => inContext(async () => {
  const unit = createUnit()
  const out = await fn(unit.view())
  await unit.commit()
  return out
})
const setting = (key: string, value: unknown) => run(unit => changeSetting(unit, key, value, { reason: 'test', confirm: true }))

async function account(name: string): Promise<Actor> {
  const who = person([])
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', ?, ?)', who.accountId, name, NOV_24, NOV_24)
  return who
}

/** What Identity's callback hands the module: the provider account and the refresh token, sealed. */
async function given(who: Actor, provider: 'google' | 'microsoft', subject: string, token: string) {
  const sealed = (await inContext(() => sealSpecial(token)))!
  return run(unit => consent.received(unit, { accountId: who.accountId!, provider, subject, token: sealed }))
}
const idOf = (path: string) => new URL(path, 'https://test').searchParams.get('connected')!
const blocksOf = (id: string) => rows<{ starts_at: number, ends_at: number, level: string }>('SELECT starts_at, ends_at, level FROM availability_imported_blocks WHERE connection_id = ? ORDER BY starts_at', id)
const connection = async (id: string) => (await rows<{ kind: string, label: string, token: string, provider_subject: string, state: string, failures: number }>('SELECT kind, label, token, provider_subject, state, failures FROM availability_calendar_connections WHERE id = ?', id))[0]
const revokes = () => rows<{ payload: string }>('SELECT payload FROM core_jobs WHERE name = \'availability.revoke-calendar\' ORDER BY created_at')
const token = (access: string, refresh?: string) => Response.json({ access_token: access, token_type: 'Bearer', expires_in: 3599, ...(refresh ? { refresh_token: refresh } : {}) })

let ana: Actor, ben: Actor

beforeAll(async () => {
  setClock(NOV_24)
  await setModule('availability', true)
  await setModule('crewcall', true)
  await setting('core.locale.time-zone', 'Europe/London')
  await setting('core.sign-in.google-client-id', 'client-cal.apps.googleusercontent.com')
  await setting('core.sign-in.microsoft-client-id', '00000000-aaaa-4bbb-8ccc-000000000048')
  await setting('core.sign-in.microsoft-tenants', [TENANT])
  await saveKey('CORE_GOOGLE_CLIENT_SECRET', 'test-google-secret')
  await saveKey('CORE_MICROSOFT_CLIENT_SECRET', 'test-microsoft-secret')
  ;[ana, ben] = [await account('Ana'), await account('Ben')]
})

beforeEach(() => {
  resetRateLimits()
  seen = []
  answer = () => new Response('not stubbed', { status: 500 })
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const s = { url: String(input instanceof Request ? input.url : input), method: init?.method ?? 'GET', body: String(init?.body ?? ''), headers: new Headers(init?.headers) }
    seen.push(s)
    return answer(s)
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  crew.calls = []
})

describe('offering Google and Microsoft (I1)', () => {
  it('offers each while its switch is on and its provider is set up, and refuses a consent while switched off', async () => {
    expect((await req(ana, 'GET', '/api/availability/calendars')).body.offers).toEqual({ ics: true, google: true, microsoft: true })
    await setting('availability.import.google', false)
    expect((await req(ana, 'GET', '/api/availability/calendars')).body.offers).toEqual({ ics: true, google: false, microsoft: true })
    expect(await inContext(() => consent.offers('google'))).toBe(false)
    const refused = await given(ana, 'google', 'g-ana', 'refresh-ana').catch(e => e)
    expect(isRefusal(refused) && refused.code).toBe('availability.calendar.off')
    expect(await rows('SELECT id FROM availability_calendar_connections WHERE account_id = ?', ana.accountId)).toEqual([])
    await setting('availability.import.google', true)
    await saveKey('CORE_MICROSOFT_CLIENT_SECRET', null)
    expect((await req(ana, 'GET', '/api/availability/calendars')).body.offers.microsoft).toBe(false)
    await saveKey('CORE_MICROSOFT_CLIENT_SECRET', 'test-microsoft-secret')
  })
})

describe('a Google calendar (I2, I3, I4, T-AV-32, T-AV-33)', () => {
  it('keeps the sealed token, reads free/busy in spans, drops a firm commitment, and a reconnect replaces the token', async () => {
    const path = await given(ana, 'google', 'g-ana', 'refresh-ana-1')
    expect(path).toMatch(/^\/members\/availability\/calendars\?connected=avcc_/)
    const id = idOf(path)
    const row = (await connection(id))!
    expect(row).toMatchObject({ kind: 'google', label: 'Google', provider_subject: 'g-ana', state: 'active' })
    expect(row.token).not.toContain('refresh-ana-1')
    expect(await inContext(() => openSpecial(row.token))).toBe('refresh-ana-1')
    expect(await rows('SELECT count(*) AS n FROM core_jobs WHERE name = \'availability.refresh-calendar\' AND json_extract(payload, \'$.connectionId\') = ?', id)).toEqual([{ n: 1 }])

    crew.calls = [{ accountId: ana.accountId!, kind: 'call', from: Date.UTC(2026, 11, 2, 18), to: Date.UTC(2026, 11, 2, 19), firm: true, labelKey: 'crewcall.call', record: null }]
    answer = (s) => {
      if (s.url === GOOGLE_TOKEN) return token('access-ana')
      const asked = JSON.parse(s.body) as { timeMin: string }
      const busy = Date.parse(asked.timeMin) === NOV_24
        ? [{ start: '2026-12-01T18:00:00Z', end: '2026-12-01T20:00:00Z' }, { start: '2026-12-02T18:00:00Z', end: '2026-12-02T19:00:00Z' }]
        : [{ start: '2027-02-01T10:00:00Z', end: '2027-02-01T11:00:00Z' }]
      return Response.json({ kind: 'calendar#freeBusy', calendars: { primary: { busy } } })
    }
    await run(unit => refreshJob(unit, id))
    const asked = seen.filter(s => s.url === FREEBUSY)
    expect(asked.length).toBe(2)
    expect(asked.every(s => s.headers.get('authorization') === 'Bearer access-ana')).toBe(true)
    expect(JSON.parse(asked[0]!.body)).toEqual({ timeMin: new Date(NOV_24).toISOString(), timeMax: new Date(NOV_24 + 60 * DAY).toISOString(), items: [{ id: 'primary' }] })
    expect(await blocksOf(id)).toEqual([
      { starts_at: Date.UTC(2026, 11, 1, 18), ends_at: Date.UTC(2026, 11, 1, 20), level: 'busy' },
      { starts_at: Date.UTC(2027, 1, 1, 10), ends_at: Date.UTC(2027, 1, 1, 11), level: 'busy' },
    ])

    expect(idOf(await given(ana, 'google', 'g-ana', 'refresh-ana-2'))).toBe(id)
    expect(await rows('SELECT id FROM availability_calendar_connections WHERE account_id = ?', ana.accountId)).toEqual([{ id }])
    expect(await inContext(async () => openSpecial((await connection(id))!.token))).toBe('refresh-ana-2')
  })

  it('refuses a new provider account past import.max-connections, before writing anything', async () => {
    await setting('availability.import.max-connections', 1)
    const refused = await given(ana, 'google', 'g-ana-work', 'refresh-work').catch(e => e)
    expect(isRefusal(refused) && refused.code).toBe('availability.calendar.too-many')
    expect((await rows('SELECT count(*) AS n FROM availability_calendar_connections WHERE account_id = ?', ana.accountId))[0]).toEqual({ n: 1 })
    await setting('availability.import.max-connections', 3)
  })
})

describe('a Microsoft calendar (I3, T-AV-32)', () => {
  it('asks for times and status only, follows pages, keeps busy, out of office and tentative as chosen, and stores a rotated token', async () => {
    const id = idOf(await given(ben, 'microsoft', `${TENANT}:oid-ben`, 'refresh-ben-1'))
    const page = (value: unknown[], next?: string) => Response.json({ value, ...(next ? { '@odata.nextLink': next } : {}) })
    const at = (dateTime: string) => ({ dateTime, timeZone: 'UTC' })
    answer = (s) => {
      if (s.url === MS_TOKEN) return token('access-ben', 'refresh-ben-2')
      if (s.url.includes('skiptoken')) {
        return page([
          { showAs: 'tentative', start: at('2026-12-04T10:00:00.0000000'), end: at('2026-12-04T11:00:00.0000000') },
          { showAs: 'busy', isAllDay: true, start: at('2026-12-05T00:00:00.0000000'), end: at('2026-12-06T00:00:00.0000000') },
        ])
      }
      return page([
        { showAs: 'busy', start: at('2026-12-01T18:00:00.0000000'), end: at('2026-12-01T20:00:00.0000000') },
        { showAs: 'oof', start: at('2026-12-02T09:00:00.0000000'), end: at('2026-12-02T17:00:00.0000000') },
        { showAs: 'free', start: at('2026-12-03T09:00:00.0000000'), end: at('2026-12-03T10:00:00.0000000') },
        { showAs: 'busy', isCancelled: true, start: at('2026-12-03T11:00:00.0000000'), end: at('2026-12-03T12:00:00.0000000') },
        { showAs: 'busy', responseStatus: { response: 'declined' }, start: at('2026-12-03T13:00:00.0000000'), end: at('2026-12-03T14:00:00.0000000') },
      ], `${GRAPH}?$skiptoken=abc`)
    }
    await run(unit => refreshJob(unit, id))
    const first = new URL(seen.find(s => s.url.startsWith(GRAPH))!.url)
    expect(first.searchParams.get('$select')).toBe('showAs,isAllDay,isCancelled,responseStatus,start,end')
    expect(first.searchParams.get('$select')).not.toContain('subject')
    expect(seen.find(s => s.url.startsWith(GRAPH))!.headers.get('prefer')).toBe('outlook.timezone="UTC"')
    expect(await blocksOf(id)).toEqual([
      { starts_at: Date.UTC(2026, 11, 1, 18), ends_at: Date.UTC(2026, 11, 1, 20), level: 'busy' },
      { starts_at: Date.UTC(2026, 11, 2, 9), ends_at: Date.UTC(2026, 11, 2, 17), level: 'busy' },
      { starts_at: Date.UTC(2026, 11, 4, 10), ends_at: Date.UTC(2026, 11, 4, 11), level: 'maybe' },
      { starts_at: Date.UTC(2026, 11, 5), ends_at: Date.UTC(2026, 11, 6), level: 'busy' },
    ])
    expect(await inContext(async () => openSpecial((await connection(id))!.token))).toBe('refresh-ben-2')
  })
})

describe('a withdrawn consent, disconnecting and erasure (I5, T-AV-34, T-AV-35)', () => {
  it('breaks at once when the provider refuses the token, and tells the person once', async () => {
    const cal = await account('Cal')
    const id = idOf(await given(cal, 'google', 'g-cal', 'refresh-cal'))
    answer = () => Response.json({ error: 'invalid_grant' }, { status: 400 })
    await run(unit => refreshJob(unit, id))
    expect(await connection(id)).toMatchObject({ state: 'broken', failures: 3 })
    await run(unit => refreshJob(unit, id))
    expect(await rows('SELECT count(*) AS n FROM core_notifications WHERE type_key = \'availability.calendar-consent-lost\' AND account_id = ?', cal.accountId)).toEqual([{ n: 1 }])
  })

  it('deletes a Google connection and its blocks at once, then withdraws the consent, retried until Google answers', async () => {
    const dee = await account('Dee')
    const id = idOf(await given(dee, 'google', 'g-dee', 'refresh-dee'))
    await rows('INSERT INTO availability_imported_blocks (id, connection_id, starts_at, ends_at, level) VALUES (?, ?, ?, ?, \'busy\')', newId('avib'), id, NOV_24 + DAY, NOV_24 + DAY + 3_600_000)
    const before = (await revokes()).length
    expect((await req(dee, 'POST', `/api/availability/calendars/${id}/disconnect`, {})).status).toBe(200)
    expect(await blocksOf(id)).toEqual([])
    expect(await connection(id)).toBeUndefined()
    const queued = (await revokes()).slice(before)
    expect(queued.length).toBe(1)
    const payload = JSON.parse(queued[0]!.payload) as { provider: 'google', token: string }
    expect(payload.provider).toBe('google')
    expect(payload.token).not.toContain('refresh-dee')

    answer = () => new Response('busy', { status: 503 })
    await expect(run(unit => revoke(payload, unit, {} as never))).rejects.toThrow()
    answer = () => new Response('', { status: 200 })
    await run(unit => revoke(payload, unit, {} as never))
    expect(seen.filter(s => s.url === REVOKE).map(s => new URLSearchParams(s.body).get('token'))).toEqual(['refresh-dee', 'refresh-dee'])
  })

  it('withdraws a Microsoft consent on erasure without holding it up, and no connection survives', async () => {
    const eve = await account('Eve')
    const id = idOf(await given(eve, 'microsoft', `${TENANT}:oid-eve`, 'refresh-eve'))
    const before = (await revokes()).length
    answer = () => new Response('down', { status: 503 })
    await inContext(() => eraseAccount(eve.accountId!))
    expect(await connection(id)).toBeUndefined()
    const queued = (await revokes()).slice(before).map(r => JSON.parse(r.payload) as { provider: string })
    expect(queued).toEqual([expect.objectContaining({ provider: 'microsoft' })])
    expect(seen.filter(s => s.url.includes('microsoft'))).toEqual([])
  })
})
