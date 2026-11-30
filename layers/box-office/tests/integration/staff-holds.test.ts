// Staff holds (BO-36; Box office specification, part 6, "Staff holds"): a manager holds places back
// in one part of the house with a label and an optional end; they are not for sale; the manager
// gives some or all back, changes the label or the end, or sells from the hold at the desk, where
// the places come back in the batch that takes them.
import { beforeAll, describe, expect, it } from 'vitest'
import { advanceClock, createUnit, nowMs, setClock } from '#kit'
import { openSession } from '../../../payments/server/services'
import sweepHolds from '../../server/tasks/sweep-holds'
import { env, inContext, person, rows } from '../../../../tests/integration/helpers'
import { buy, house, NOV_16, ready, req, type House } from './stage'

const holder = person(['box-office.hold.manage', 'payments.session.open', 'box-office.order.view', 'box-office.order.sell'])
const seller = person(['payments.session.open', 'box-office.order.view', 'box-office.order.sell'])
const claimed = async (h: House) => (await rows<{ claimed: number }>('SELECT claimed FROM box_office_pools WHERE performance_id = ?', h.performanceId))[0]!.claimed
const holds = (h: House, actor = holder) => req('GET', `/api/box-office/performances/${h.performanceId}/holds`, undefined, actor)
const hold = (h: House, body: Record<string, unknown>, actor = holder) => req('POST', `/api/box-office/performances/${h.performanceId}/holds`, { bandId: h.bandId, ...body }, actor)
const till = (input: Record<string, unknown>, actor = holder) => req('POST', '/api/payments/till/sale', { panels: [{ basket: 'box-office', input }] }, actor)
const sweep = () => inContext(() => (sweepHolds as unknown as () => Promise<void>)(), { kind: 'job' })

beforeAll(async () => {
  setClock(NOV_16)
  await ready()
  await env.DB.prepare("UPDATE payments_provider_accounts SET active = ? WHERE provider = 'cash'").bind(1).run() // these take cash
  for (const who of [holder, seller]) {
    await inContext(async () => {
      const unit = createUnit()
      await openSession(unit.view(), { accountId: who.accountId!, pointLabel: 'Desk', floatMinor: 0 })
      await unit.commit()
    })
  }
})

describe('a staff hold', () => {
  it('takes places off sale under a label, all or none, and lists them with the part of the house and who held them', async () => {
    const h = await house(5)
    expect((await hold(h, { places: 3, label: 'Director\'s guests' }, seller)).status).toBe(403)
    const made = await hold(h, { places: 3, label: 'Director\'s guests' })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(await claimed(h)).toBe(3)
    // Not for sale: three of five are held, so three cannot be bought.
    expect(await buy(h, 3)).toMatchObject({ ok: false, code: 'box-office.capacity.not-enough' })
    expect(await hold(h, { places: 3, label: 'Too many' })).toMatchObject({ status: 409 })
    expect(await claimed(h)).toBe(3)

    const listed = await holds(h)
    expect(listed.status, JSON.stringify(listed.body)).toBe(200)
    expect(listed.body.holds).toEqual([expect.objectContaining({ id: made.body.holdId, label: 'Director\'s guests', bandId: h.bandId, band: 'Stalls', held: 3, endsAt: null })])
    expect(await rows('SELECT held_by FROM box_office_holds WHERE id = ?', made.body.holdId)).toEqual([{ held_by: holder.accountId }])
    expect(listed.body.bands).toEqual([{ bandId: h.bandId, name: 'Stalls', free: 2 }])
  })

  it('gives back some places or all of them, and is then no longer listed', async () => {
    const h = await house(5)
    const { body: { holdId } } = await hold(h, { places: 4, label: 'Press' })
    const some = await req('POST', `/api/box-office/performances/${h.performanceId}/holds/${holdId}/release`, { places: 1 }, holder)
    expect(some.body, JSON.stringify(some.body)).toEqual({ released: 1 })
    expect(await claimed(h)).toBe(3)
    const rest = await req('POST', `/api/box-office/performances/${h.performanceId}/holds/${holdId}/release`, {}, holder)
    expect(rest.body).toEqual({ released: 3 })
    expect(await claimed(h)).toBe(0)
    expect((await holds(h)).body.holds).toEqual([])
    expect((await req('POST', `/api/box-office/performances/${h.performanceId}/holds/${holdId}/release`, {}, holder)).status).toBe(404)
  })

  it('goes back on sale by itself at its end, and its end and label can be changed before then', async () => {
    const h = await house(5)
    expect((await hold(h, { places: 2, label: 'Past', endsAt: nowMs() - 1 })).body).toMatchObject({ code: 'box-office.hold.ends-past' })
    const { body: { holdId } } = await hold(h, { places: 2, label: 'Wheelchair users\' seats', endsAt: nowMs() + 3_600_000 })
    const later = nowMs() + 7_200_000
    const changed = await req('PATCH', `/api/box-office/performances/${h.performanceId}/holds/${holdId}`, { label: 'Kept for spaces', endsAt: later }, holder)
    expect(changed.status, JSON.stringify(changed.body)).toBe(200)
    expect((await holds(h)).body.holds).toEqual([expect.objectContaining({ label: 'Kept for spaces', endsAt: later, held: 2 })])

    advanceClock(7_200_001)
    expect((await holds(h)).body.holds).toEqual([])
    await sweep()
    expect(await claimed(h)).toBe(0)
    expect(await buy(h, 5)).toMatchObject({ ok: true })
  })

  it('is sold from at the desk: the places come back in the batch that takes them, and only for someone who may manage holds', async () => {
    const h = await house(3)
    const { body: { holdId } } = await hold(h, { places: 3, label: 'House seats' })
    expect(await buy(h, 1)).toMatchObject({ ok: false, code: 'box-office.capacity.sold-out' })

    const shown = await req('GET', `/api/box-office/desk/holds/${holdId}`, undefined, holder)
    expect(shown.body, JSON.stringify(shown.body)).toEqual({ holdId, performanceId: h.performanceId, bandId: h.bandId, band: 'Stalls', label: 'House seats', held: 3 })
    expect((await req('GET', `/api/box-office/desk/holds/${holdId}`, undefined, seller)).status).toBe(403)

    const sale = { performanceId: h.performanceId, lines: [{ bandId: h.bandId, ticketTypeId: h.fullId, quantity: 2 }], fromHold: holdId }
    expect((await till(sale, seller)).status).toBe(403)
    const sold = await till(sale)
    expect(sold.status, JSON.stringify(sold.body)).toBe(200)
    // Two from the hold, now the sale's; one still held.
    expect(await claimed(h)).toBe(3)
    expect((await holds(h)).body.holds).toEqual([expect.objectContaining({ id: holdId, held: 1 })])
    const audit = await rows<{ detail: string }>("SELECT detail FROM core_audit WHERE record_type = 'core.performance' AND record_id = ? AND detail LIKE '%sold%'", h.performanceId)
    expect(audit.map(a => JSON.parse(a.detail))).toEqual([{ staffHold: holdId, sold: 2 }])

    // More than the hold has left: the rest must be free in the house, and here none are.
    expect((await till({ ...sale, lines: [{ bandId: h.bandId, ticketTypeId: h.fullId, quantity: 2 }] })).body).toMatchObject({ code: 'box-office.capacity.sold-out' })
    expect((await holds(h)).body.holds).toEqual([expect.objectContaining({ id: holdId, held: 1 })])
  })

  it('refuses a hold of another performance', async () => {
    const h = await house(3)
    const other = await house(3)
    const { body: { holdId } } = await hold(h, { places: 1, label: 'Mine' })
    expect((await till({ performanceId: other.performanceId, lines: [{ bandId: other.bandId, ticketTypeId: other.fullId, quantity: 1 }], fromHold: holdId })).body).toMatchObject({ code: 'box-office.hold.not-found' })
    expect((await req('POST', `/api/box-office/performances/${other.performanceId}/holds/${holdId}/release`, {}, holder)).status).toBe(404)
  })
})
