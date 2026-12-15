// Warnings on a call (U-8, U-11, U-12, I-10; rules W1 to W7, F2, F3, B6): a call against busy time,
// another commitment, a long day and a late end still saves, each warned; and an unconfirmed room is flagged.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setAccessProvider, setClock } from '#kit'
import { call, inContext, person, rows, server, testAccess } from '../../../../tests/integration/helpers'
import addUnit from '../../server/api/rehearsals/productions/[id]/units/index.post'
import unitPeople from '../../server/api/rehearsals/productions/[id]/units/[unit]/people.put'
import lineup from '../../server/api/rehearsals/calls/[id]/lineup.put'
import readSchedule from '../../server/api/rehearsals/productions/[id]/schedule.get'
import busy from '../../server/contributions/core.person-busy/calls'
import { sweep } from '../../server/sweep'
import { DAY, HOUR, NOV_24, at, castMember, env, grantedManager, kind, manager, ok, positions, production, ready, req, room } from './stage'

const more = server({
  'POST /api/rehearsals/productions/:id/units': addUnit,
  'PUT /api/rehearsals/productions/:id/units/:unit/people': unitPeople,
  'PUT /api/rehearsals/calls/:id/lineup': lineup,
  'GET /api/rehearsals/productions/:id/schedule': readSchedule,
})
let lead = ''
const sm = () => person(['rehearsals.schedule.manage', 'spaces.booking.request'], { accountId: lead })
async function m<T = any>(method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(more, method, path, { actor: sm(), body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const callBody = (productionId: string, kindTermId: string, startsAt: number, endsAt: number, extra: Record<string, unknown> = {}) => ({
  productionId, kindTermId, title: null, startsAt, endsAt, bookableId: null, place: 'The studio', notes: null, privateNotes: null, ...extra,
})
const named = (...accountIds: string[]) => accountIds.map(accountId => ({ accountId, fromAt: null, untilAt: null }))
const clashes = (callId: string) => rows<{ account_id: string }>('SELECT account_id FROM rehearsals_call_people WHERE call_id = ? AND clash = 1 ORDER BY account_id', callId).then(r => r.map(x => x.account_id))
async function setting(key: string, value: unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), key as never, value as never, { reason: 'test' })
    await unit.commit()
  })
}
async function stated(accountId: string, date: string, from: string, until: string, level: 'busy' | 'maybe') {
  const stamp = Date.now()
  await env.DB.prepare('INSERT INTO availability_exceptions (id, account_id, first_date, last_date, from_local, until_local, level, reason, reason_shared, entered_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?, ?)')
    .bind(newId('avex'), accountId, date, date, from, until, level, accountId, stamp, stamp).run()
}
const rules = (warnings: { rule: string, accountId: string | null }[]) => warnings.map(w => `${w.rule}:${w.accountId ?? 'call'}`).sort()

beforeAll(async () => {
  await ready()
  await positions()
  lead = await grantedManager()
})
afterAll(() => {
  setAccessProvider(testAccess)
  setClock(undefined)
})

describe('warnings never refuse (U-8, U-12; W1 to W5, F2)', () => {
  it('saves a call against busy time, another call, a long day and a late end, warning on each, and sets clash only for busy', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const kindId = await kind()
    const [ann, ben, cat, dan] = [await castMember(productionId, 'Ann'), await castMember(productionId, 'Ben'), await castMember(productionId, 'Cat'), await castMember(productionId, 'Dan')]
    const { unitId } = ok(await m('POST', `/api/rehearsals/productions/${productionId}/units`, { label: '2.1' }))
    ok(await m('PUT', `/api/rehearsals/productions/${productionId}/units/${unitId}/people`, { people: [ann, dan].map(accountId => ({ accountId, part: null })) }))
    await stated(ann, '2026-12-08', '19:00', '21:00', 'busy')
    await stated(dan, '2026-12-08', '22:00', '23:00', 'maybe')

    // Ben is called to another production's published call that evening.
    const { productionId: other } = await production()
    await rows('INSERT INTO productions_team_members (id, production_id, account_id, position_id, joined_on, created_at) SELECT ?, ?, ?, position_id, \'2026-11-01\', ? FROM productions_team_members WHERE account_id = ?', newId('ptm'), other, ben, Date.now(), ben)
    const elsewhere = ok(await req(sm(), 'POST', '/api/rehearsals/calls', { ...callBody(other, kindId, at(0, 18), at(0, 20)), people: named(ben) })).callId
    ok(await req(sm(), 'POST', `/api/rehearsals/calls/${elsewhere}/publish`, {}))
    // Cat is already called for five hours earlier that day.
    ok(await req(sm(), 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, at(0, 10), at(0, 15)), people: named(cat) }))

    const made = ok(await req(sm(), 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, at(0, 18), at(0, 23, 30)), units: [{ unitId, atLocal: null }], people: named(ben, cat) }))
    expect(rules(made.warnings)).toEqual([`W2:${ann}`, `W2:${dan}`, `W3:${ben}`, `W4:${cat}`, 'W5:call'])
    expect(made.warnings.find((w: { rule: string, accountId: string }) => w.accountId === dan)).toMatchObject({ level: 'maybe' })
    expect(made.warnings.find((w: { rule: string }) => w.rule === 'W3')).toMatchObject({ labelKey: 'rehearsals.person-busy.call' })
    expect(await clashes(made.callId)).toEqual([ann, ben].sort())

    // A new lineup reckons again: without Ben, his clash goes with him.
    const changed = ok(await m('PUT', `/api/rehearsals/calls/${made.callId}/lineup`, { people: named(cat) }))
    expect(rules(changed.warnings)).toEqual([`W2:${ann}`, `W2:${dan}`, `W4:${cat}`, 'W5:call'])
    expect(await clashes(made.callId)).toEqual([ann])

    const outside = ok(await req(sm(), 'POST', '/api/rehearsals/calls', callBody(productionId, kindId, Date.UTC(2027, 0, 5, 19), Date.UTC(2027, 0, 5, 21))))
    expect(rules(outside.warnings)).toEqual(['W1:call'])
  })
})

describe('published calls are commitments elsewhere (F3)', () => {
  it('gives core.person-busy the people called to published calls only, each with the call', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const kindId = await kind()
    const ann = await castMember(productionId, 'Ann')
    const draft = ok(await req(sm(), 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, at(3, 19), at(3, 22)), people: [{ accountId: ann, fromAt: at(3, 20), untilAt: null }] })).callId
    expect(await inContext(() => busy.busy({ accountIds: [ann], from: at(3, 0), to: at(4, 0) }))).toEqual([])
    ok(await req(sm(), 'POST', `/api/rehearsals/calls/${draft}/publish`, {}))
    expect(await inContext(() => busy.busy({ accountIds: [ann], from: at(3, 0), to: at(4, 0) }))).toEqual([
      { accountId: ann, kind: 'rehearsal', from: at(3, 20), to: at(3, 22), firm: true, labelKey: 'rehearsals.person-busy.call', record: { type: 'rehearsals.call', id: draft } },
    ])
  })
})

describe('under 18 (U-11; W6, W7)', () => {
  it('marks only the person under 18 on the call\'s date, to managers, and warns of a late finish once the setting is set', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const kindId = await kind()
    const [young, grown] = [await castMember(productionId, 'Young'), await castMember(productionId, 'Grown')]
    await env.DB.prepare('INSERT INTO core_age_markers (account_id, turns_18_on, source, recorded_by, recorded_at) VALUES (?, \'2027-03-01\', \'staff\', ?, ?)').bind(young, lead, Date.now()).run()
    const late = { ...callBody(productionId, kindId, at(5, 19), at(5, 22, 30)), people: named(young, grown) }
    const made = ok(await req(sm(), 'POST', '/api/rehearsals/calls', late))
    expect(rules(made.warnings)).toEqual([`W6:${young}`])

    const seen = ok(await m('GET', `/api/rehearsals/productions/${productionId}/schedule`))
    expect(seen.calls[0].people).toEqual(expect.arrayContaining([expect.objectContaining({ accountId: young, underEighteen: true }), expect.objectContaining({ accountId: grown, underEighteen: false })]))
    const reader = await call(more, 'GET', `/api/rehearsals/productions/${productionId}/schedule`, { actor: person(['rehearsals.schedule.view'], { accountId: newId('acc') }) })
    expect(JSON.stringify(await reader.json())).not.toContain('underEighteen')

    await setting('core.under-18.latest-finish', '22:00')
    const again = ok(await req(sm(), 'POST', '/api/rehearsals/calls', { ...late, startsAt: at(6, 19), endsAt: at(6, 22, 30) }))
    expect(rules(again.warnings)).toEqual([`W6:${young}`, `W7:${young}`])
  })
})

describe('a room still unconfirmed close to the day (I-10; B6)', () => {
  it('flags a published call whose room is still requested within the warning time and reminds its managers once', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const kindId = await kind()
    const { bookableId } = await room()
    const startsAt = at(4, 19)
    const booker = manager()
    const callId = ok(await req(booker, 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, startsAt, startsAt + 3 * HOUR), bookableId, place: null })).callId
    ok(await req(booker, 'POST', `/api/rehearsals/calls/${callId}/publish`, {}))
    await rows('UPDATE rehearsals_calls SET room_state = \'requested\' WHERE id = ?', callId)
    const sweepNow = () => inContext(async () => {
      const unit = createUnit()
      await sweep(unit.view())
      await unit.commit()
    })
    const told = () => rows('SELECT account_id FROM core_notifications WHERE type_key = \'rehearsals.manager.room-unconfirmed\' AND subject_id = ?', callId)

    setClock(startsAt - 3 * DAY)
    await sweepNow()
    expect(await told()).toEqual([])
    setClock(startsAt - 40 * HOUR)
    await sweepNow()
    await sweepNow()
    expect(await told()).toEqual([{ account_id: lead }])
    const seen = ok(await m('GET', `/api/rehearsals/productions/${productionId}/schedule`))
    expect(seen.calls.find((c: { id: string }) => c.id === callId)).toMatchObject({ roomState: 'requested', roomUnconfirmed: true })

    // Moved a day on with its room asked for again, its managers are warned again (lane B's review, R9).
    setClock(startsAt - 3 * DAY)
    ok(await req(booker, 'PATCH', `/api/rehearsals/calls/${callId}`, { kindTermId: kindId, title: null, startsAt: startsAt + DAY, endsAt: startsAt + DAY + 3 * HOUR, bookableId, place: null, notes: null, privateNotes: null }))
    await rows('UPDATE rehearsals_calls SET room_state = \'requested\' WHERE id = ?', callId)
    setClock(startsAt + DAY - 40 * HOUR)
    await sweepNow()
    await sweepNow()
    expect(await told()).toEqual([{ account_id: lead }, { account_id: lead }])
  })

  it('warns about thirty calls\' unconfirmed rooms in the one sweep, within the unit\'s statement limit', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const kindId = await kind()
    const startsAt = at(12, 19)
    const calls: string[] = []
    for (let i = 0; i < 30; i++) {
      const { bookableId } = await room()
      const callId = ok(await req(manager(), 'POST', '/api/rehearsals/calls', { ...callBody(productionId, kindId, startsAt, startsAt + 3 * HOUR), bookableId, place: null })).callId
      ok(await req(manager(), 'POST', `/api/rehearsals/calls/${callId}/publish`, {}))
      calls.push(callId)
    }
    await rows('UPDATE rehearsals_calls SET room_state = \'requested\' WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(calls))
    setClock(startsAt - 40 * HOUR)
    await inContext(async () => {
      const unit = createUnit()
      await sweep(unit.view())
      await unit.commit()
    })
    const told = await rows('SELECT DISTINCT subject_id FROM core_notifications WHERE type_key = \'rehearsals.manager.room-unconfirmed\' AND subject_id IN (SELECT value FROM json_each(?))', JSON.stringify(calls))
    expect(told).toHaveLength(30)
    setClock(NOV_24)
  })
})
