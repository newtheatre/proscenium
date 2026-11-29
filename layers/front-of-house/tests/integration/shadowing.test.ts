// FH-51, shadowed shifts (SH1 to SH3): a shadow place at sign-up for someone who does not meet the
// duty yet, extra to the shift's places; the lead's tick after check-in; Training's step source.
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { inContext, person, rows, server } from '../../../../tests/integration/helpers'
import shadowPost from '../../server/api/front-of-house/assignments/[id]/shadow.post'
import source from '../../server/contributions/training.step-source/shadowed-shift'
import { duty, performance, ready, req, setting, shift, shiftRow, MINUTE } from './stage'

const shadowRoute = server({ 'POST /api/front-of-house/assignments/:id/shadow': shadowPost })
async function tick(assignmentId: string, confirmed: boolean, actor: ReturnType<typeof person>): Promise<{ status: number, body: any }> {
  const r = await shadowRoute(new Request(`https://test/api/front-of-house/assignments/${assignmentId}/shadow`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(actor), 'idempotency-key': newId('idem') },
    body: JSON.stringify({ confirmed }),
  }))
  return { status: r.status, body: await r.json() }
}
const member = () => person(['front-of-house.shift.sign-up', 'front-of-house.shift.view'])
const lead = () => person(['front-of-house.assignment.check-in', 'front-of-house.shadow.confirm'])

beforeAll(ready)
afterEach(() => setClock(undefined))

describe('FH-51: shadowed shifts', () => {
  it('signs someone who lacks the duty up as a shadow, outside the places, one shadow place by default', async () => {
    const p = await performance()
    const id = await shift(p.id, await duty('Duty manager', { requirements: ['fact:front-of-house.on-shift'] }), 1)
    const [ann, bob] = [member(), member()]
    const first = await req('POST', `/api/front-of-house/shifts/${id}/sign-up`, {}, ann)
    expect(first.status, JSON.stringify(first.body)).toBe(200)
    expect(first.body).toMatchObject({ shadowing: true })
    expect((await shiftRow(id)).places_taken).toBe(0)
    expect((await req('POST', `/api/front-of-house/shifts/${id}/sign-up`, {}, bob)).body.code).toBe('front-of-house.not-eligible')
    expect((await req('POST', `/api/front-of-house/assignments/${first.body.assignmentId}/release`, {}, ann)).status).toBe(200)
    expect((await shiftRow(id)).places_taken).toBe(0)
    expect((await req('POST', `/api/front-of-house/shifts/${id}/sign-up`, {}, bob)).body).toMatchObject({ shadowing: true })
    await setting('front-of-house.shifts.shadow-places', 0)
    expect((await req('POST', `/api/front-of-house/shifts/${await shift(p.id, await duty('Duty manager', { requirements: ['fact:front-of-house.on-shift'] }), 1)}/sign-up`, {}, ann)).body.code).toBe('front-of-house.not-eligible')
    await setting('front-of-house.shifts.shadow-places', 1)
  })

  it('lets the lead tick Shadowed after check-in, never their own, and counts it for Training', async () => {
    const p = await performance()
    const dutyId = await duty('Box office lead', { requirements: ['fact:front-of-house.on-shift'] })
    const id = await shift(p.id, dutyId, 1)
    const cat = member()
    const a = (await req('POST', `/api/front-of-house/shifts/${id}/sign-up`, {}, cat)).body.assignmentId as string
    const row = await shiftRow(id)
    const leader = lead()
    expect((await tick(a, true, leader)).body.code).toBe('front-of-house.not-checked-in')
    setClock(row.window_opens_at as number + MINUTE)
    expect((await req('POST', `/api/front-of-house/assignments/${a}/check-in`, {}, cat)).status).toBe(200)
    expect((await tick(a, true, person(['front-of-house.shadow.confirm'], { accountId: cat.accountId }))).body.code).toBe('core.access.own-record')
    expect((await tick(a, true, member())).status).toBe(403)
    const done = await tick(a, true, leader)
    expect(done.status, JSON.stringify(done.body)).toBe(200)
    expect(await rows('SELECT name FROM core_events WHERE name = \'front-of-house.shadow.confirmed\' AND record_id = ?', a)).toHaveLength(1)
    const day = (await rows<{ operating_day: string }>('SELECT operating_day FROM core_performances WHERE id = ?', p.id))[0]!.operating_day
    expect(await inContext(() => source.occurrences([cat.accountId!], { dutyId }, '2026-01-01'))).toEqual([{ accountId: cat.accountId, occurrenceId: a, on: day, confirmedBy: leader.accountId }])
    expect(await inContext(() => source.occurrences([cat.accountId!], { dutyId: 'fhd_other' }, '2026-01-01'))).toEqual([])
    expect((await tick(a, false, leader)).status).toBe(200)
    expect(await inContext(() => source.occurrences([cat.accountId!], { dutyId }, '2026-01-01'))).toEqual([])
  })
})
