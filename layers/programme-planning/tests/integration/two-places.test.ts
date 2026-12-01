// PP-14, W7 and P2: a person on two entries placed at overlapping times is warned of on both, named only
// to readers who may see entries; another entry's pencil holds its people too, and an entry's own does not;
// an act in a host's line-up (PP-18) brings its people onto the host, and a pencil is warned of too, as a note.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import type { Actor } from '#kit'
import { call, rows, server } from '../../../../tests/integration/helpers'
import placementsPost from '../../server/api/programme-planning/plans/[id]/placements.post'
import pencilsPost from '../../server/api/programme-planning/plans/[id]/pencils.post'
import decisionPost from '../../server/api/programme-planning/plans/[id]/entries/[entry]/[decision].post'
import lineUpsPost from '../../server/api/programme-planning/plans/[id]/line-ups.post'
import peoplePut from '../../server/api/programme-planning/entries/[entry]/people.put'
import { looker, programmer, req, season, started, venue } from './stage'

const app = server({
  'POST /api/programme-planning/plans/:id/placements': placementsPost,
  'POST /api/programme-planning/plans/:id/pencils': pencilsPost,
  'POST /api/programme-planning/plans/:id/entries/:entry/:decision': decisionPost,
  'PUT /api/programme-planning/entries/:entry/people': peoplePut,
  'POST /api/programme-planning/plans/:id/line-ups': lineUpsPost,
})
const HOUR = 3_600_000
// 2 February 2027 is in winter, so London is on UTC.
const FEB_2 = Date.UTC(2027, 1, 2)

async function ask(actor: Actor, method: string, path: string, body?: unknown) {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
const version = async (planId: string) => (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version
async function account(name: string): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'self\', 0)', id, name)
  return id
}

async function stage() {
  const planId = await started((await season()).slug)
  const base = `/api/programme-planning/plans/${planId}`
  const entry = async (title: string, people: string[], accept = true) => {
    const entryId = (await req(programmer, 'POST', `${base}/entries`, { title, kind: 'own', minutes: 120 })).body.entryId as string
    expect((await ask(programmer, 'PUT', `/api/programme-planning/entries/${entryId}/people`, { people: people.map(accountId => ({ accountId, role: 'member', told: false })) })).status).toBe(200)
    if (accept) expect((await ask(programmer, 'POST', `${base}/entries/${entryId}/accept`, { version: await version(planId) })).status).toBe(200)
    return entryId
  }
  const place = async (entryId: string, spaceId: string, startsAt: number) => {
    const res = await ask(programmer, 'POST', `${base}/placements`, { entryId, spaceId, startsAt, version: await version(planId) })
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    return res.body.performanceId as string
  }
  const pencil = async (entryId: string, spaceId: string, startsAt: number) => {
    const res = await ask(programmer, 'POST', `${base}/pencils`, { entryId, spaceId, startsAt, version: await version(planId) })
    expect(res.status, JSON.stringify(res.body)).toBe(200)
  }
  const warnings = async (actor: Actor, spaceId: string, performanceId: string) => {
    const board = await req(actor, 'GET', `${base}/board?day=2027-02-02`)
    expect(board.status, JSON.stringify(board.body)).toBe(200)
    const items = board.body.occupancy.find((o: { spaceId: string }) => o.spaceId === spaceId).items
    const found = items.find((i: { record: { id: string } }) => i.record.id === performanceId).placement.warnings as { kind: string, with: { id: string, label: string | null }, elsewhere?: { labelKey: string } }[]
    return found.filter(w => w.kind === 'two-places').map(w => [w.with.label ?? w.with.id, w.elsewhere?.labelKey])
  }
  const join = async (entryId: string, performanceId: string) => {
    const res = await ask(programmer, 'POST', `${base}/line-ups`, { entryId, performanceId, version: await version(planId) })
    expect(res.status, JSON.stringify(res.body)).toBe(200)
  }
  const pencilled = async (spaceId: string) => {
    const board = await req(programmer, 'GET', `${base}/board?day=2027-02-02`)
    const item = board.body.occupancy.find((o: { spaceId: string }) => o.spaceId === spaceId).items.find((i: { kind: string }) => i.kind === 'pencil')
    return (item.pencil.warnings as { kind: string, note: boolean, hard: boolean, with: { label: string | null } }[]).map(w => [w.kind, w.with.label, w.note, w.hard])
  }
  return { entry, place, pencil, warnings, join, pencilled }
}

describe('in two places (PP-14)', () => {
  it('warns on both shows when one person is in each at overlapping times, and not when they only touch', async () => {
    const s = await stage()
    const [east, west, late] = [await venue('Two Places East'), await venue('Two Places West'), await venue('Two Places Late')]
    const sam = await account('Sam Both')
    const one = await s.place(await s.entry('East Show', [sam]), east.spaceId, FEB_2 + 18 * HOUR)
    const two = await s.place(await s.entry('West Show', [sam]), west.spaceId, FEB_2 + 19 * HOUR)
    const three = await s.place(await s.entry('Late Show', [sam]), late.spaceId, FEB_2 + 20 * HOUR)

    expect(await s.warnings(programmer, east.spaceId, one)).toEqual([['Sam Both', 'programme-planning.person-busy.placement']])
    expect(await s.warnings(programmer, west.spaceId, two)).toEqual([['Sam Both', 'programme-planning.person-busy.placement'], ['Sam Both', 'programme-planning.person-busy.placement']])
    expect(await s.warnings(programmer, late.spaceId, three)).toEqual([['Sam Both', 'programme-planning.person-busy.placement']])
    // U-04: East ends at 20:00 as Late starts, so they only touch. Without entry.view, no names.
    expect((await s.warnings(looker, east.spaceId, one))).toEqual([[sam, 'programme-planning.person-busy.placement']])
  })

  it('counts another entry\'s pencil for its people, but never the entry\'s own', async () => {
    const s = await stage()
    const [hall, side] = [await venue('Pencil Person Hall'), await venue('Pencil Person Side')]
    const pat = await account('Pat Pencilled')
    const placed = await s.entry('Placed Show', [pat])
    const shown = await s.place(placed, hall.spaceId, FEB_2 + 18 * HOUR)
    expect(await s.warnings(programmer, hall.spaceId, shown)).toEqual([])

    await s.pencil(await s.entry('Maybe Show', [pat], false), side.spaceId, FEB_2 + 18 * HOUR)
    expect(await s.warnings(programmer, hall.spaceId, shown)).toEqual([['Pat Pencilled', 'programme-planning.person-busy.pencil']])
  })

  it('brings an act\'s people onto its host, and warns a pencil as a note', async () => {
    const s = await stage()
    const [stage1, stage2, stage3] = [await venue('Act Host Hall'), await venue('Act Other Hall'), await venue('Act Pencil Hall')]
    const ana = await account('Ana Act')
    const host = await s.place(await s.entry('Variety Night', []), stage1.spaceId, FEB_2 + 18 * HOUR)
    await s.join(await s.entry('Juggling Act', [ana]), host)
    const other = await s.place(await s.entry('Solo Set', [ana]), stage2.spaceId, FEB_2 + 19 * HOUR)
    expect(await s.warnings(programmer, stage1.spaceId, host)).toEqual([['Ana Act', 'programme-planning.person-busy.placement']])
    expect(await s.warnings(programmer, stage2.spaceId, other)).toEqual([['Ana Act', 'programme-planning.person-busy.placement']])

    await s.pencil(await s.entry('Maybe Set', [ana], false), stage3.spaceId, FEB_2 + 18 * HOUR)
    expect(await s.pencilled(stage3.spaceId)).toEqual([['two-places', 'Ana Act', true, false], ['two-places', 'Ana Act', true, false]])
  })
})
