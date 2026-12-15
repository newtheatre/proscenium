// Issuing and telling (I-4 to I-7; rules S1 to S4, N1 to N3): a sheet publishes its window's drafts
// and sends each person one message of their own calls; changes reach only those they affect, once.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { advanceClock, changeSetting, createUnit, newId, setClock } from '#kit'
import { call, deliver, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import addUnit from '../../server/api/rehearsals/productions/[id]/units/index.post'
import unitPeople from '../../server/api/rehearsals/productions/[id]/units/[unit]/people.put'
import lineup from '../../server/api/rehearsals/calls/[id]/lineup.put'
import issue from '../../server/api/rehearsals/productions/[id]/sheets.post'
import preview from '../../server/api/rehearsals/productions/[id]/sheets/preview.get'
import { myCalls } from '../../server/mine'
import { NOV_24, at, castMember, code, kind, manager, ok, positions, production, ready, req } from './stage'

const more = server({
  'POST /api/rehearsals/productions/:id/units': addUnit,
  'PUT /api/rehearsals/productions/:id/units/:unit/people': unitPeople,
  'PUT /api/rehearsals/calls/:id/lineup': lineup,
  'POST /api/rehearsals/productions/:id/sheets': issue,
  'GET /api/rehearsals/productions/:id/sheets/preview': preview,
})
const sm = manager()
async function m<T = any>(method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(more, method, path, { actor: sm, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

const callBody = (productionId: string, kindTermId: string, day: number, extra: Record<string, unknown> = {}) => ({
  productionId, kindTermId, title: `Day ${day}`, startsAt: at(day, 19), endsAt: at(day, 22), bookableId: null, place: 'The studio', notes: null, privateNotes: null, ...extra,
})
const told = (type: string, accountId?: string) => rows<{ account_id: string, n: number }>(
  `SELECT account_id, count(*) AS n FROM core_notifications WHERE type_key = ? ${accountId ? 'AND account_id = ?' : ''} GROUP BY account_id ORDER BY account_id`, ...[type, accountId].filter(Boolean))
const variables = async (type: string, accountId: string) => (await rows<{ payload: string }>('SELECT payload FROM core_notifications WHERE type_key = ? AND account_id = ? ORDER BY created_at DESC LIMIT 1', type, accountId))
  .map(r => JSON.parse(r.payload) as Record<string, string>)[0]

/** A production with three cast, one unit holding the first two. */
async function company() {
  const { productionId } = await production()
  const cast = [await castMember(productionId, 'Hamlet'), await castMember(productionId, 'Ophelia'), await castMember(productionId, 'Horatio')]
  const { unitId } = ok(await m('POST', `/api/rehearsals/productions/${productionId}/units`, { label: '1.2', name: 'A room in the castle' }))
  ok(await m('PUT', `/api/rehearsals/productions/${productionId}/units/${unitId}/people`, { people: cast.slice(0, 2).map(accountId => ({ accountId, part: null })) }))
  return { productionId, cast, unitId, kindId: await kind() }
}
const named = (...accountIds: string[]) => accountIds.map(accountId => ({ accountId, fromAt: null, untilAt: null }))

beforeAll(async () => {
  await ready()
  await positions()
})
afterAll(() => setClock(undefined))

describe('publishing one call (I-5; S4)', () => {
  it('tells its people about that call alone, with their own time and running order', async () => {
    const { productionId, cast, unitId, kindId } = await company()
    const { callId } = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 0), units: [{ unitId, atLocal: '19:30' }], people: [{ accountId: cast[0], fromAt: at(0, 19, 30), untilAt: null }] }))
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${callId}/publish`, {}))
    expect((await told('rehearsals.call.yours')).filter(r => cast.includes(r.account_id)).map(r => r.account_id).sort()).toEqual(cast.slice(0, 2).sort())
    expect((await variables('rehearsals.call.yours', cast[0]!))!.yours).toMatch(/Day 0, The studio\. You are called from 19:30\. Running order: 19:30 1\.2 A room in the castle\./)
    expect(await rows('SELECT told_version FROM rehearsals_call_people WHERE call_id = ?', callId)).toEqual([{ told_version: 0 }, { told_version: 0 }])
  })
})

describe('issuing a call sheet (I-4; S1 to S3)', () => {
  it('publishes the window\'s drafts in one unit and sends each person one message of their own calls', async () => {
    const { productionId, cast, unitId, kindId } = await company()
    const drafts = []
    for (const day of [1, 2, 3, 4]) drafts.push(ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, day), people: named(cast[day % 2]!) })).callId)
    for (const day of [5, 6]) {
      const { callId } = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, day), units: [{ unitId, atLocal: null }] }))
      ok(await req(sm, 'POST', `/api/rehearsals/calls/${callId}/publish`, {}))
    }
    const window = 'coversFrom=2026-12-09&coversTo=2026-12-15'
    const seen = ok(await m('GET', `/api/rehearsals/productions/${productionId}/sheets/preview?${window}&message=${encodeURIComponent('Week two: off book for Act 1.')}`))
    expect(seen).toMatchObject({ number: 1, calls: 6, drafts: 4, people: 2, sample: { name: expect.any(String), intro: 'Week two: off book for Act 1.' } })
    expect(await told('rehearsals.sheet.yours')).toEqual([])
    expect((await m('GET', `/api/rehearsals/productions/${productionId}/sheets/preview?coversFrom=2026-12-25&coversTo=2026-12-26`)).body).toMatchObject({ calls: 0, sample: null })
    expect((await call(more, 'GET', `/api/rehearsals/productions/${productionId}/sheets/preview?${window}`, { actor: person([], { accountId: cast[0]! }) })).status).toBe(403)
    const sheet = ok(await m('POST', `/api/rehearsals/productions/${productionId}/sheets`, { coversFrom: '2026-12-09', coversTo: '2026-12-15', message: 'Week two: off book for Act 1.' }))
    expect(sheet).toMatchObject({ number: 1, published: 4, told: 2 })
    expect(await rows('SELECT state, sheet_id FROM rehearsals_calls WHERE id IN (SELECT value FROM json_each(?)) GROUP BY state, sheet_id', JSON.stringify(drafts))).toEqual([{ state: 'published', sheet_id: sheet.sheetId }])
    expect(await rows('SELECT number, calls_published, people_told FROM rehearsals_sheets WHERE id = ?', sheet.sheetId)).toEqual([{ number: 1, calls_published: 4, people_told: 2 }])
    expect(await told('rehearsals.sheet.yours')).toEqual(expect.arrayContaining([{ account_id: cast[0], n: 1 }, { account_id: cast[1], n: 1 }]))
    expect((await told('rehearsals.sheet.yours', cast[2]))).toEqual([])
    const hers = (await variables('rehearsals.sheet.yours', cast[1]!))!
    expect(hers.intro).toBe('Week two: off book for Act 1.')
    expect(hers.calls.split('\n').map(l => l.match(/Day \d/)?.[0])).toEqual(['Day 1', 'Day 3', 'Day 5', 'Day 6'])
    expect(seen.sample.calls).toBe(hers.calls)
    expect(code(await m('POST', `/api/rehearsals/productions/${productionId}/sheets`, { coversFrom: '2026-12-25', coversTo: '2026-12-26', message: null }))).toBe('rehearsals.sheet.empty')
  })

  it('tells a team member called to nothing, once the setting is on', async () => {
    const { productionId, cast, kindId } = await company()
    ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 8), people: named(cast[0]!) }))
    await inContext(async () => {
      const unit = createUnit()
      await changeSetting(unit.view(), 'rehearsals.sheets.tell-uncalled', true, { reason: 'test' })
      await unit.commit()
    })
    ok(await m('POST', `/api/rehearsals/productions/${productionId}/sheets`, { coversFrom: '2026-12-16', coversTo: '2026-12-16', message: null }))
    expect((await variables('rehearsals.sheet.yours', cast[2]!))!.calls).toBe('You are not called between Wednesday 16 December and Wednesday 16 December.')
    await inContext(async () => {
      const unit = createUnit()
      await changeSetting(unit.view(), 'rehearsals.sheets.tell-uncalled', false, { reason: 'test' })
      await unit.commit()
    })
  })
})

describe('change notices (I-6; N1 to N3)', () => {
  it('tells only those a change affects, once however many edits, and the removed at once', async () => {
    setClock(NOV_24)
    const { productionId, cast, kindId } = await company()
    const body = { ...callBody(productionId, kindId, 10), people: named(cast[0]!, cast[1]!) }
    const { callId } = ok(await req(sm, 'POST', '/api/rehearsals/calls', body))
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${callId}/publish`, {}))
    await deliver()

    ok(await m('PUT', `/api/rehearsals/calls/${callId}/lineup`, { people: [{ accountId: cast[0], fromAt: at(10, 20), untilAt: null }, ...named(cast[1]!)] }))
    ok(await m('PUT', `/api/rehearsals/calls/${callId}/lineup`, { people: [{ accountId: cast[0], fromAt: at(10, 20, 30), untilAt: null }, ...named(cast[1]!, cast[2]!)] }))
    expect(await told('rehearsals.call.changed', cast[0])).toEqual([])
    // A job delivered before its time is skipped, so the clock moves past the gathering first.
    advanceClock(11 * 60_000)
    await deliver()
    expect(await told('rehearsals.call.changed')).toEqual([{ account_id: cast[0], n: 1 }])
    expect((await variables('rehearsals.call.changed', cast[0]!))!.yours).toMatch(/from 20:30/)
    expect(await told('rehearsals.call.yours', cast[2])).toEqual([{ account_id: cast[2], n: 1 }])
    // Someone added after a change hears of the call as new, so it is not marked Changed for them (R7).
    const changedFor = async (who: string) => (await inContext(() => myCalls(who))).find(c => c.id === callId)!.changed
    expect([await changedFor(cast[0]!), await changedFor(cast[2]!)]).toEqual([true, false])

    const asked = await m('PUT', `/api/rehearsals/calls/${callId}/lineup`, { people: named(cast[0]!, cast[2]!) })
    expect(code(asked)).toBe('rehearsals.confirm-removal')
    ok(await m('PUT', `/api/rehearsals/calls/${callId}/lineup`, { people: named(cast[0]!, cast[2]!), confirmRemoval: true }))
    expect(await told('rehearsals.call.uncalled')).toEqual([{ account_id: cast[1], n: 1 }])
  })

  it('tells everyone of a move at once within short notice, and everyone of a cancellation with its note', async () => {
    const { productionId, cast, kindId } = await company()
    const { callId } = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 12), people: named(cast[0]!, cast[1]!) }))
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${callId}/publish`, {}))
    setClock(at(12, 9))
    ok(await req(sm, 'PATCH', `/api/rehearsals/calls/${callId}`, { ...callBody(productionId, kindId, 12, { startsAt: at(12, 18) }), productionId: undefined }))
    await deliver()
    for (const person of cast.slice(0, 2)) expect(await told('rehearsals.call.changed', person)).toEqual([{ account_id: person, n: 1 }])
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${callId}/cancel`, { note: 'The director is unwell.' }))
    expect((await variables('rehearsals.call.cancelled', cast[1]!))!.note).toBe('The director is unwell.')
    setClock(NOV_24)
  })

  it('does not tell someone of a cancellation before they were told of the call', async () => {
    setClock(NOV_24)
    const { productionId, cast, kindId } = await company()
    const { callId } = ok(await req(sm, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, 14), people: named(cast[0]!) }))
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${callId}/publish`, {}))
    ok(await m('PUT', `/api/rehearsals/calls/${callId}/lineup`, { people: named(cast[0]!, cast[2]!) }))
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${callId}/cancel`, { note: 'The hall flooded.' }))
    expect(await told('rehearsals.call.cancelled', cast[0])).toEqual([{ account_id: cast[0], n: 1 }])
    expect(await told('rehearsals.call.cancelled', cast[2])).toEqual([])
  })
})
