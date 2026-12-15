// RH-37 and RH-38 (rules U3, L1): someone leaving the team drops off units and calls from their leaving
// date, told per published call; a cancelled production cancels its future calls and rooms, telling each person once.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { call, deliver, env, person, rows, server } from '../../../../tests/integration/helpers'
import leave from '../../../productions/server/api/productions/[id]/team/[member]/leave.post'
import cancelProduction from '../../../core/server/api/core/productions/[id]/cancel.post'
import { NOV_24, at, kind, manager, ok, positions, production, ready, req, room } from './stage'
import { PRODUCTION_CANCELLED } from '../../server/lifecycle'

const more = server({ 'POST /api/productions/:id/team/:member/leave': leave, 'POST /api/core/productions/:id/cancel': cancelProduction })
const producer = person(['productions.team.manage', 'core.production.cancel'])
const sm = manager()
const send = async (path: string, body: unknown) => ok({ ...await call(more, 'POST', path, { actor: producer, body, headers: { 'idempotency-key': newId('req') } }).then(async r => ({ status: r.status, body: await r.json() })) })
const told = (type: string, accountId: string) => rows<{ payload: string }>('SELECT payload FROM core_notifications WHERE type_key = ? AND account_id = ? ORDER BY created_at', type, accountId)

/** A team member, returning the account and the team row. */
async function member(productionId: string, name: string): Promise<{ accountId: string, teamMemberId: string }> {
  const accountId = newId('acc')
  const teamMemberId = newId('ptm')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(accountId, name, Date.now()).run()
  const [p] = await rows<{ id: string }>('SELECT id FROM productions_positions WHERE archived_at IS NULL ORDER BY sort LIMIT 1')
  await env.DB.prepare('INSERT INTO productions_team_members (id, production_id, account_id, position_id, joined_on, created_at) VALUES (?, ?, ?, ?, \'2026-11-01\', ?)')
    .bind(teamMemberId, productionId, accountId, p!.id, Date.now()).run()
  return { accountId, teamMemberId }
}
async function makeCall(productionId: string, day: number, people: string[], extra: Record<string, unknown> = {}): Promise<string> {
  return ok(await req(sm, 'POST', '/api/rehearsals/calls', {
    productionId, kindTermId: await kind(), title: `Day ${day}`, startsAt: at(day, 19), endsAt: at(day, 22), bookableId: null, place: 'The studio', notes: null, privateNotes: null,
    people: people.map(accountId => ({ accountId, fromAt: null, untilAt: null })), ...extra,
  })).callId
}
const calledTo = (callId: string) => rows<{ account_id: string }>('SELECT account_id FROM rehearsals_call_people WHERE call_id = ? ORDER BY account_id', callId).then(r => r.map(x => x.account_id))

beforeAll(async () => {
  await ready()
  await positions()
})
afterAll(() => setClock(undefined))

describe('someone leaving the team (RH-37; U3)', () => {
  it('drops them from units at once and from calls from their leaving date, telling them per published call', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const ann = await member(productionId, 'Ann Leaving')
    const ben = await member(productionId, 'Ben Staying')
    const before = await makeCall(productionId, 1, [ann.accountId, ben.accountId])
    const published = await makeCall(productionId, 3, [ann.accountId, ben.accountId])
    const draft = await makeCall(productionId, 4, [ann.accountId])
    for (const id of [before, published]) ok(await req(sm, 'POST', `/api/rehearsals/calls/${id}/publish`, {}))
    const unitId = newId('rhun')
    const [{ id: scheduleId }] = await rows<{ id: string }>('SELECT id FROM rehearsals_schedules WHERE production_id = ?', productionId) as [{ id: string }]
    await rows('INSERT INTO rehearsals_units (id, schedule_id, label, sort, state, created_at, updated_at) VALUES (?, ?, \'1.1\', 1, \'active\', ?, ?)', unitId, scheduleId, NOV_24, NOV_24)
    await rows('INSERT INTO rehearsals_unit_people (unit_id, account_id, created_at) VALUES (?, ?, ?)', unitId, ann.accountId, NOV_24)

    await send(`/api/productions/${productionId}/team/${ann.teamMemberId}/leave`, { leftOn: '2026-12-10' })
    await deliver()
    expect(await calledTo(before)).toEqual([ann.accountId, ben.accountId].sort())
    expect(await calledTo(published)).toEqual([ben.accountId])
    expect(await calledTo(draft)).toEqual([])
    expect(await rows('SELECT 1 FROM rehearsals_unit_people WHERE unit_id = ?', unitId)).toEqual([])
    expect((await told('rehearsals.call.uncalled', ann.accountId)).map(r => JSON.parse(r.payload).callId)).toEqual([published])
    expect(await told('rehearsals.call.uncalled', ben.accountId)).toEqual([])
    expect(await rows('SELECT version FROM rehearsals_calls WHERE id = ?', published)).toEqual([{ version: 1 }])
  })
})

describe('a cancelled production (RH-38; L1)', () => {
  it('cancels every published call not yet started and deletes the drafts, with their rooms, telling each person once', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const cat = await member(productionId, 'Cat Cast')
    const { bookableId } = await room()
    const first = await makeCall(productionId, 2, [cat.accountId], { bookableId, place: null })
    const second = await makeCall(productionId, 5, [cat.accountId])
    const draft = await makeCall(productionId, 6, [cat.accountId], { bookableId, place: null })
    for (const id of [first, second]) ok(await req(sm, 'POST', `/api/rehearsals/calls/${id}/publish`, {}))
    await rows('UPDATE core_productions SET state = \'published\' WHERE id = ?', productionId)
    const [reason] = await rows<{ id: string }>('SELECT id FROM core_terms WHERE vocabulary_key = \'core.cancel-reason\' AND retired_at IS NULL LIMIT 1')

    await send(`/api/core/productions/${productionId}/cancel`, { reasonTermId: reason!.id })
    await deliver()
    expect(await rows('SELECT state, cancel_note FROM rehearsals_calls WHERE id IN (?, ?, ?)', first, second, draft)).toEqual(Array(2).fill({ state: 'cancelled', cancel_note: PRODUCTION_CANCELLED }))
    expect(await calledTo(draft)).toEqual([])
    for (const id of [first, draft]) expect(await rows('SELECT state FROM spaces_bookings WHERE origin_id = ?', id)).toEqual([{ state: 'cancelled' }])
    const messages = await told('rehearsals.production.cancelled', cat.accountId)
    expect(messages).toHaveLength(1)
    expect(JSON.parse(messages[0]!.payload).calls).toContain('Day 2')
    expect(JSON.parse(messages[0]!.payload).calls).toContain('Day 5')
    expect(await told('rehearsals.call.cancelled', cat.accountId)).toEqual([])
  })
})
