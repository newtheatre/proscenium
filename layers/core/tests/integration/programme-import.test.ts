// C-63: a programme imported from a spreadsheet or a pretalx schedule (IM1 to IM5), applied and
// undone in chunks as bulk jobs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import createVenue from '../../server/api/core/venues/index.post'
import createSeason from '../../server/api/core/seasons/index.post'
import listImports from '../../server/api/core/imports/index.get'
import createImport from '../../server/api/core/imports/index.post'
import readImport from '../../server/api/core/imports/[id].get'
import mapImport from '../../server/api/core/imports/[id]/mapping.put'
import applyImport from '../../server/api/core/imports/[id]/apply.post'
import undoImport from '../../server/api/core/imports/[id]/undo.post'
import { changeSetting, createUnit } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { call, deliver, env, inContext, person, rows, sent, server } from '../../../../tests/integration/helpers'

const admin = person(['core.venue.manage', 'core.season.manage', 'core.programme.import', 'core.production.view'])
const handle = server({
  'POST /api/core/venues': createVenue,
  'POST /api/core/seasons': createSeason,
  'GET /api/core/imports': listImports,
  'POST /api/core/imports': createImport,
  'GET /api/core/imports/:id': readImport,
  'PUT /api/core/imports/:id/mapping': mapImport,
  'POST /api/core/imports/:id/apply': applyImport,
  'POST /api/core/imports/:id/undo': undoImport,
})
const req = async (method: string, path: string, body?: object, actor = admin) => {
  const r = await call(handle, method, path, { actor, body })
  return { status: r.status, body: await r.json() as any }
}
const csv = (lines: string[]) => btoa(lines.join('\n'))
const setSetting = (key: string, value: unknown) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit, key, value, { confirm: true })
  await unit.commit()
})

let n = 0
let room = ''
let seasonId = ''
beforeEach(async () => {
  resetRateLimits()
  sent.length = 0
  n++
  await setSetting('core.locale.time-zone', 'Europe/London')
  room = `Import Hall ${n}`
  expect((await req('POST', '/api/core/venues', { name: room })).status).toBe(200)
  const season = await req('POST', '/api/core/seasons', { name: `Import season ${n}`, startsOn: '2031-01-01', endsOn: '2031-12-31' })
  seasonId = season.body.id
})
afterEach(async () => {
  vi.restoreAllMocks()
  await env.DB.prepare("DELETE FROM core_settings WHERE key IN ('core.locale.time-zone', 'core.units.statement-limit')").run()
})

const sheet = (rows: string[][]) => csv([['Reference', 'Title', 'Date', 'Start', 'End', 'Room', 'People'].join(','), ...rows.map(r => r.join(','))])
const start = (body: object) => req('POST', '/api/core/imports', { kind: 'spreadsheet', seasonId, collectionId: null, ...body })
async function applied(id: string, counts: { new: number, updated: number, confirmNone?: boolean }) {
  const r = await req('POST', `/api/core/imports/${id}/apply`, counts)
  expect(r.status).toBe(200)
  await deliver()
  return (await req('GET', `/api/core/imports/${id}`)).body
}
const madeBy = (id: string) => rows<{ id: string, title: string, state: string, external_ref: string }>('SELECT id, title, state, external_ref FROM core_productions WHERE import_id = ? ORDER BY title', id)
const datesOf = (id: string) => rows<{ id: string, state: string, starts_at: number }>('SELECT id, state, starts_at FROM core_performances WHERE import_id = ? ORDER BY starts_at', id)

describe('import-all-draft', () => {
  it('previews with the room guessed, then makes every production and date a draft, with its people credited', async () => {
    const r = await start({ file: sheet([
      [`h${n}`, 'Hamlet', '2031-05-01', '19:30', '22:00', room, 'Ada Lovelace; Alan Turing'],
      [`h${n}`, 'Hamlet', '02/05/2031', '19:30', '22:00', room, ''],
      [`m${n}`, 'Macbeth', '2031-05-03', '7.30pm', '22:00', room, ''],
    ]) })
    expect(r.status).toBe(200)
    expect(r.body.state).toBe('previewed')
    expect(r.body.summary).toMatchObject({ total: 3, new: 3, updated: 0, refused: [], rooms: [room] })
    expect(Object.keys(r.body.mapping.rooms)).toEqual([room])
    const view = await applied(r.body.id, { new: 3, updated: 0 })
    expect(view).toMatchObject({ state: 'applied', made: { productions: 2, performances: 3 } })
    const made = await madeBy(r.body.id)
    expect(made.map(p => [p.title, p.state])).toEqual([['Hamlet', 'draft'], ['Macbeth', 'draft']])
    expect((await datesOf(r.body.id)).map(d => d.state)).toEqual(['draft', 'draft', 'draft'])
    expect((await datesOf(r.body.id))[0]!.starts_at).toBe(Date.parse('2031-05-01T18:30:00Z'))
    const credits = await rows<{ credited_name: string, role: string }>('SELECT credited_name, role FROM core_production_credits WHERE production_id = ? ORDER BY credited_name', made[0]!.id)
    expect(credits).toEqual([{ credited_name: 'Ada Lovelace', role: 'Performer' }, { credited_name: 'Alan Turing', role: 'Performer' }])
  })

  it('marks what it makes as having no effects or warnings only when the person says so on applying (ruling R3)', async () => {
    const plain = await start({ file: sheet([[`p${n}`, 'Plain', '2031-05-01', '19:30', '22:00', room, '']]) })
    await applied(plain.body.id, { new: 1, updated: 0 })
    expect(await rows('SELECT effects_confirmed_none AS e, advisories_confirmed_none AS a FROM core_productions WHERE import_id = ?', plain.body.id)).toEqual([{ e: 0, a: 0 }])

    const said = await start({ file: sheet([[`s${n}`, 'Said', '2031-05-02', '19:30', '22:00', room, ''], [`t${n}`, 'Told', '2031-05-03', '19:30', '22:00', room, '']]) })
    await applied(said.body.id, { new: 2, updated: 0, confirmNone: true })
    expect(await rows('SELECT effects_confirmed_none AS e, advisories_confirmed_none AS a, state FROM core_productions WHERE import_id = ?', said.body.id)).toEqual([{ e: 1, a: 1, state: 'draft' }, { e: 1, a: 1, state: 'draft' }])
    const [audit] = await rows<{ actor_account_id: string, detail: string }>("SELECT actor_account_id, detail FROM core_audit WHERE record_id = ? AND detail LIKE '%applying%'", said.body.id)
    expect(JSON.parse(audit!.detail)).toMatchObject({ confirmNone: true })
    expect(audit!.actor_account_id).toBeTruthy()
  })

  it('refuses to apply while a room is unmapped, or when the counts confirmed are no longer the preview\'s', async () => {
    const r = await start({ file: sheet([[`u${n}`, 'Unmapped', '2031-06-01', '19:30', '22:00', 'Nowhere', '']]) })
    expect(r.body.summary.refused).toEqual([{ line: 2, reason: 'room-unmapped' }])
    expect((await req('POST', `/api/core/imports/${r.body.id}/apply`, { new: 0, updated: 0 })).body.code).toBe('core.import.rows-refused')
    const spaceId = r.body.options.spaces.find((s: { label: string }) => s.label === room).value
    const mapped = await req('PUT', `/api/core/imports/${r.body.id}/mapping`, { rooms: { Nowhere: spaceId }, categories: {}, tracks: {} })
    expect(mapped.body.summary).toMatchObject({ new: 1, refused: [] })
    expect((await req('POST', `/api/core/imports/${r.body.id}/apply`, { new: 2, updated: 0 })).body.code).toBe('core.import.counts-changed')
    const skipped = await req('PUT', `/api/core/imports/${r.body.id}/mapping`, { rooms: { Nowhere: 'skip' }, categories: {}, tracks: {} })
    expect(skipped.body.summary).toMatchObject({ new: 0, skipped: 1 })
  })

  it('is only for someone who may import a programme', async () => {
    expect((await start({ file: sheet([]) })).body.code).toBe('core.import.empty')
    expect((await req('GET', '/api/core/imports', undefined, person(['core.production.view']))).status).toBe(403)
  })
})

describe('import-repeat-updates', () => {
  it('updates what the same references made before instead of making them again, and leaves a date that has left draft', async () => {
    const first = await start({ file: sheet([[`r${n}`, 'The Tempest', '2031-07-01', '19:30', '22:00', room, ''], [`r${n}`, 'The Tempest', '2031-07-02', '19:30', '22:00', room, '']]) })
    await applied(first.body.id, { new: 2, updated: 0 })
    const again = await start({ file: sheet([[`r${n}`, 'The Tempest (revival)', '2031-07-01', '19:30', '22:15', room, ''], [`r${n}`, 'The Tempest (revival)', '2031-07-02', '19:30', '22:00', room, '']]) })
    expect(again.body.summary).toMatchObject({ new: 0, updated: 2 })
    await applied(again.body.id, { new: 0, updated: 2 })
    const productions = await rows<{ title: string }>('SELECT title FROM core_productions WHERE external_ref = ?', `sheet:r${n}`)
    expect(productions).toEqual([{ title: 'The Tempest (revival)' }])
    const dates = await rows<{ ends_at: number }>('SELECT ends_at FROM core_performances WHERE external_ref LIKE ? ORDER BY starts_at', `sheet:r${n}@%`)
    expect(dates.map(d => d.ends_at)).toEqual([Date.parse('2031-07-01T21:15:00Z'), Date.parse('2031-07-02T21:00:00Z')])
  })
})

describe('import-chunk-repeat-safe', () => {
  it('applies in chunks inside the statement limit, and a chunk delivered twice makes nothing twice', async () => {
    await setSetting('core.units.statement-limit', 30)
    const lines = Array.from({ length: 5 }, (_, i) => [`c${n}-${i}`, `Chunked ${i}`, `2031-08-0${i + 1}`, '19:30', '22:00', room, ''])
    const r = await start({ file: sheet(lines) })
    expect((await req('POST', `/api/core/imports/${r.body.id}/apply`, { new: 5, updated: 0 })).status).toBe(200)
    for (let round = 0; sent.length && round < 10; round++) {
      const batch = sent.splice(0)
      await deliver()
      sent.push(...batch)
      await deliver()
    }
    const view = (await req('GET', `/api/core/imports/${r.body.id}`)).body
    expect(view).toMatchObject({ state: 'applied', done: 5, made: { productions: 5, performances: 5 } })
    const jobs = await rows<{ n: number }>('SELECT count(*) AS n FROM core_jobs WHERE name = \'core.apply-import\' AND payload LIKE ?', `%${r.body.id}%`)
    expect(jobs[0]!.n).toBeGreaterThan(1)
  })
})

describe('import-undo-refused-when-sold', () => {
  it('refuses undo naming what has left draft, and otherwise removes everything it made', async () => {
    const r = await start({ file: sheet([[`s${n}`, 'Sold Show', '2031-09-01', '19:30', '22:00', room, 'Grace Hopper'], [`d${n}`, 'Draft Show', '2031-09-02', '19:30', '22:00', room, '']]) })
    await applied(r.body.id, { new: 2, updated: 0 })
    const sold = (await madeBy(r.body.id)).find(p => p.title === 'Sold Show')!
    await rows("UPDATE core_performances SET state = 'scheduled' WHERE production_id = ?", sold.id)
    const refused = await req('POST', `/api/core/imports/${r.body.id}/undo`, {})
    expect(refused.status).toBe(409)
    expect(refused.body.code).toBe('core.import.undo-blocked')
    expect(refused.body.reason).toContain('Sold Show')
    await rows("UPDATE core_performances SET state = 'draft' WHERE production_id = ?", sold.id)
    expect((await req('POST', `/api/core/imports/${r.body.id}/undo`, {})).status).toBe(200)
    await deliver()
    expect((await req('GET', `/api/core/imports/${r.body.id}`)).body).toMatchObject({ state: 'undone', made: { productions: 0, performances: 0 } })
    expect(await rows('SELECT id FROM core_production_credits WHERE production_id = ?', sold.id)).toEqual([])
  })
})

describe('import-waits-for-undo', () => {
  it('refuses a new import while an undo is still running, so its counts are not taken from half-removed rows', async () => {
    const rowsOf = [[`w${n}`, 'Waiting Show', '2031-10-01', '19:30', '22:00', room, '']]
    const r = await start({ file: sheet(rowsOf) })
    await applied(r.body.id, { new: 1, updated: 0 })
    expect((await req('POST', `/api/core/imports/${r.body.id}/undo`, {})).status).toBe(200)
    const early = await start({ file: sheet(rowsOf) })
    expect(early.status).toBe(409)
    expect(early.body.code).toBe('core.import.busy')
    await deliver()
    const again = await start({ file: sheet(rowsOf) })
    expect(again.status).toBe(200)
    expect((await req('GET', `/api/core/imports/${again.body.id}`)).body.summary).toMatchObject({ new: 1, updated: 0 })
  })
})

describe('import-private-address-refused', () => {
  it('refuses a private address, and a redirect to one, before reading anything', async () => {
    const pretalx = (url: string) => req('POST', '/api/core/imports', { kind: 'pretalx', url, seasonId, collectionId: null })
    for (const url of ['https://127.0.0.1/fest/schedule/', 'https://10.1.2.3/fest/', 'https://localhost/fest/'])
      expect((await pretalx(url)).body.code).toBe('core.import.address-refused')
    const fetched: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
      fetched.push(String(input))
      return new Response(null, { status: 302, headers: { location: 'https://192.168.0.5/schedule.json' } })
    })
    expect((await pretalx('https://pretalx.example.org/fest/')).body.code).toBe('core.import.address-refused')
    expect(fetched).toEqual(['https://pretalx.example.org/fest/schedule/export/schedule.json'])
  })

  it('reads a public pretalx schedule as one draft production for each session', async () => {
    const schedule = { schedule: { conference: { acronym: `fest${n}`, days: [{ rooms: { [room]: [
      { code: 'TALK1', title: 'Keynote', date: '2031-10-01T10:00:00+01:00', duration: '01:00', room, type: 'Talk', persons: [{ public_name: 'Ada Lovelace' }] },
    ] } }] } } }
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(schedule), { headers: { 'content-type': 'application/json' } }))
    const r = await req('POST', '/api/core/imports', { kind: 'pretalx', url: 'https://pretalx.example.org/fest/schedule/', seasonId, collectionId: null })
    expect(r.body.summary).toMatchObject({ new: 1, refused: [] })
    await applied(r.body.id, { new: 1, updated: 0 })
    const made = await rows<{ kind: string, external_ref: string }>('SELECT kind, external_ref FROM core_productions WHERE import_id = ?', r.body.id)
    expect(made).toEqual([{ kind: 'event', external_ref: `pretalx:fest${n}:TALK1` }])
  })
})
