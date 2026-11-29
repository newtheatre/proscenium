// BO-74: Box office's door figures for Festival (headcount, measures, Inside on the Tonight hub) and
// the planners it already tells of a change, its ticket holders.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { inContext, person, rows } from '../../../../tests/integration/helpers'
import headcountIn from '../../server/contributions/core.measure/headcount-in'
import walkUps from '../../server/contributions/core.measure/walk-ups'
import inside from '../../server/contributions/core.tonight-figure/inside'
import door from '../../server/contributions/festival.headcount/door'
import doorSheet from '../../server/contributions/festival.sheet-section/door'
import ticketHolders from '../../server/contributions/festival.told-elsewhere/ticket-holders'
import { buy, house, NOV_16, ready, req, type House } from './stage'

const steward = person(['box-office.ticket.admit'])
const ALPHABET = '234567abcdefghijklmnopqrstuvwxyz'
const tapId = () => `hct_${Array.from(crypto.getRandomValues(new Uint8Array(26)), b => ALPHABET[b % 32]).join('')}`
const tap = (kind: 'in' | 'out', quantity: number) => ({ kind, id: tapId(), quantity, at: Date.now() })
let guests = 0

async function press(performanceId: string, items: unknown[]) {
  const res = await req('POST', `/api/box-office/performances/${performanceId}/headcount/taps`, { items, deviceLabel: 'Festival door' }, steward)
  expect(res.status, JSON.stringify(res.body)).toBe(200)
}

async function reserved(h: House): Promise<string> {
  const made = await buy(h, 1)
  if (!made.ok) throw new Error(made.code)
  const done = await req('POST', `/api/box-office/baskets/${made.basket.orderId}/reserve`, { expectedTotalMinor: made.basket.totalMinor, email: `festival-figures${++guests}@example.org`, name: 'Festival Guest' }, null, { 'x-basket-token': made.basket.token })
  expect(done.body.state, JSON.stringify(done.body)).toBe('reserved')
  return (await rows<{ account_id: string }>('SELECT account_id FROM box_office_orders WHERE id = ?', made.basket.orderId))[0]!.account_id
}

const dayOf = async (performanceId: string) => (await rows<{ d: string }>('SELECT operating_day AS d FROM core_performances WHERE id = ?', performanceId))[0]!.d
const dropIn = (performanceId: string) => rows('UPDATE core_performances SET shape = \'drop-in\', doors_at = NULL WHERE id = ?', performanceId)

beforeAll(async () => {
  setClock(NOV_16)
  resetRateLimits()
  await ready()
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'box-office.reservations.confirm-email', false, { reason: 'test', confirm: true })
    await changeSetting(unit.view(), 'box-office.checkout.payment-timing', 'buyer-chooses', { reason: 'test', confirm: true })
    await unit.commit()
  })
})

describe('told elsewhere (festival.told-elsewhere)', () => {
  it('names the planners holding live tickets for the performance and no one else', async () => {
    const h = await house(10)
    const holder = await reserved(h)
    const other = await house(10)
    const elsewhere = await reserved(other)
    const told = await inContext(() => ticketHolders.accountsAlreadyTold(h.performanceId, [holder, elsewhere, 'acc_nobody']))
    expect(told).toEqual([holder])
    expect(await inContext(() => ticketHolders.accountsAlreadyTold(h.performanceId, []))).toEqual([])
  })
})

describe('the door figures', () => {
  it('gives Festival the counter\'s figures, and Reports counted in and walk-ups less undone presses', async () => {
    const timed = await house(10, { houseCapacity: 50 })
    const open = await house(10, { houseCapacity: 20 })
    await dropIn(open.performanceId)
    const undone = tap('in', 5)
    await press(timed.performanceId, [tap('in', 3), undone])
    await press(timed.performanceId, [{ kind: 'undo', id: tapId(), reversesId: undone.id, at: Date.now() }])
    await press(open.performanceId, [tap('in', 18), tap('out', 2)])

    const counts = await inContext(() => door.counts([timed.performanceId, open.performanceId]))
    expect(counts[timed.performanceId]).toMatchObject({ in: 3, walkUps: 3, inside: 3, admitted: 0, capacity: 50 })
    expect(counts[open.performanceId]).toMatchObject({ in: 18, out: 2, inside: 16, capacity: 20 })

    const read = async (measure: typeof headcountIn, performanceId: string) => {
      const day = await dayOf(performanceId)
      const answer = await inContext(() => measure.read({ from: day, to: day, scope: { performance: performanceId }, by: [] }))
      return answer === 'unsupported' ? answer : answer.rows.map(r => r.value)
    }
    expect(await read(headcountIn, timed.performanceId)).toEqual([3])
    expect(await read(walkUps, timed.performanceId)).toEqual([3])
    expect(await read(headcountIn, open.performanceId)).toEqual([18])
    expect(await read(walkUps, open.performanceId)).toEqual([0])
    const [place] = await rows<{ space_id: string }>('SELECT space_id FROM core_performances WHERE id = ?', open.performanceId)
    const sheet = await inContext(() => doorSheet.rows(place!.space_id, '2000-01-01'))
    expect(sheet).toEqual([])
    const today = await inContext(async () => doorSheet.rows(place!.space_id, await dayOf(open.performanceId)))
    expect(today).toEqual([[expect.any(String), expect.any(String), 0, 18, '16 of 20']])
  })

  it('shows Inside on the Tonight hub for a drop-in performance only, in attention near capacity', async () => {
    const timed = await house(10, { houseCapacity: 50 })
    const open = await house(10, { houseCapacity: 20 })
    await dropIn(open.performanceId)
    expect(await inContext(() => inside.read(timed.performanceId))).toBeNull()
    expect(await inContext(() => inside.read(open.performanceId))).toMatchObject({ value: 0, state: 'ok' })
    await press(open.performanceId, [tap('in', 19)])
    expect(await inContext(() => inside.read(open.performanceId))).toMatchObject({ value: 19, state: 'attention', to: `/live/door/${open.performanceId}` })
  })
})
