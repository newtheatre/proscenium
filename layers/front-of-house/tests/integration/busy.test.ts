// FH-52 (busy): a live place on a shift is busy time, call to end, firm once confirmed; nobody else is named.
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { setClock } from '#kit'
import { inContext } from '../../../../tests/integration/helpers'
import busy from '../../server/contributions/core.person-busy/front-of-house'
import { duty, performance, ready, req, setting, shift, shiftRow, volunteer } from './stage'

beforeAll(async () => {
  await ready()
  await setting('front-of-house.shifts.confirmation', 'manager')
})
afterEach(() => setClock(undefined))

describe('FH-52: who is on shift', () => {
  it('gives each asked person\'s live shifts, a request not firm, a confirmed place firm', async () => {
    const p = await performance()
    const id = await shift(p.id, await duty('Usher'), 3)
    const [ivy, jon, kai] = [volunteer(), volunteer(), volunteer()]
    const requested = (await req('POST', `/api/front-of-house/shifts/${id}/sign-up`, {}, ivy)).body.assignmentId
    await req('POST', `/api/front-of-house/shifts/${id}/sign-up`, {}, jon)
    await req('POST', `/api/front-of-house/assignments/${requested}/confirm`, {})
    await req('POST', `/api/front-of-house/shifts/${id}/sign-up`, {}, kai)
    const row = await shiftRow(id)
    const window = { from: row.call_at as number - 1, to: row.ends_at as number + 1 }
    const items = await inContext(() => busy.busy({ accountIds: [ivy.accountId!, jon.accountId!], ...window }))
    expect(items).toEqual(expect.arrayContaining([
      { accountId: ivy.accountId, kind: 'shift', from: row.call_at, to: row.ends_at, firm: true, labelKey: 'front-of-house.person-busy.shift', record: { type: 'front-of-house.shift', id } },
      { accountId: jon.accountId, kind: 'shift', from: row.call_at, to: row.ends_at, firm: false, labelKey: 'front-of-house.person-busy.shift', record: { type: 'front-of-house.shift', id } },
    ]))
    expect(items.some(i => i.accountId === kai.accountId)).toBe(false)
    expect(await inContext(() => busy.busy({ accountIds: [ivy.accountId!], from: row.ends_at as number, to: row.ends_at as number + 1000 }))).toEqual([])
    await setting('front-of-house.shifts.confirmation', 'automatic')
  })
})
