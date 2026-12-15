// FH-18 and UI-05: the on-shift bar comes with the shift window and goes with it, agreeing with the
// front-of-house.on-shift fact one minute before the window opens, inside it and one minute after.
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { setClock } from '#kit'
import { describeViewer } from '../../../core/server/interface/viewer'
import { inContext, person } from '../../../../tests/integration/helpers'
import { duty, holds, manager, performance, ready, req, shift, shiftRow, MINUTE } from './stage'

beforeAll(ready)
afterEach(() => setClock(undefined))

const steward = () => person(['front-of-house.shift.sign-up', 'front-of-house.shift.view'])
const londonClock = (ms: number) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms)
const barFor = async (actor: ReturnType<typeof person>) => (await inContext(() => describeViewer(actor))).onShift

describe('FH-18: the on-shift bar', () => {
  it('shows while the window is open, names the duty and the show, and agrees with the fact', async () => {
    const p = await performance()
    const id = await shift(p.id, await duty('Steward'))
    const amy = steward()
    expect((await req('POST', `/api/front-of-house/shifts/${id}/sign-up`, {}, amy)).status).toBe(200)
    const row = await shiftRow(id)
    const [opensAt, closesAt] = [row.window_opens_at as number, row.window_closes_at as number]

    setClock(opensAt - MINUTE)
    expect(await barFor(amy)).toBeUndefined()
    expect(await holds('front-of-house.on-shift', amy)).toBe(false)

    setClock(opensAt + MINUTE)
    expect(await barFor(amy)).toEqual({
      performanceId: p.id,
      label: 'front-of-house.on-shift-bar.title',
      params: { duty: expect.stringMatching(/^Steward/), title: expect.stringMatching(/^Front of house show/), call: londonClock(row.call_at as number) },
      until: closesAt + 1,
      to: `/live/front-of-house/${p.id}`,
    })
    expect(await holds('front-of-house.on-shift', amy)).toBe(true)

    setClock(closesAt + MINUTE)
    expect(await barFor(amy)).toBeUndefined()
    expect(await holds('front-of-house.on-shift', amy)).toBe(false)
  })

  it('is absent for someone who can work any night but has no shift, and for someone signed out', async () => {
    const p = await performance()
    setClock((await shiftRow(await shift(p.id, await duty('Usher')))).window_opens_at as number + MINUTE)
    expect(await barFor(manager)).toBeUndefined()
    expect((await inContext(() => describeViewer({ kind: 'anonymous' } as never))).onShift).toBeUndefined()
  })
})
