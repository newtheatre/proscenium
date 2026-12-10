// Linked tills: one sale shared by the seller's devices, a clash when two hold items, leaving and
// linking again, joining another person's till with its code, and noticing the link was lost.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SharedSale } from '../../app/composables/usePaymentsTillLink'
import { answers, intent, makeTill, mount, settle, stubTill, type TillStubs } from './till-harness'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const tablet = { id: 'tablet', name: 'Tablet', accountId: 'a' }
const theirs = (over: Partial<SharedSale> = {}): SharedSale => ({ rev: 1, by: 'tablet', inputs: { gallery: { count: 3 } }, pricing: { codes: [], staff: [] }, sale: null, ...over })
const deviceRoom = (stubs: TillStubs) => stubs.rooms.find(r => r.channel === 'device.payments.till')!

async function linkedTill(over: Record<string, unknown> = {}, query: Record<string, string> = {}) {
  vi.useFakeTimers()
  const stubs = stubTill(answers(over), query)
  const made = makeTill(stubs)
  mount(stubs)
  const room = deviceRoom(stubs)
  room.devices.value = [...room.devices.value, tablet]
  await settle()
  return { stubs, room, ...made }
}

describe('linked tills', () => {
  it('passes this device\'s sale to the others after a pause, once for each change', async () => {
    const { till, room } = await linkedTill()
    expect([till.linked.linked.value, till.linked.syncLabel.value]).toEqual([true, 'payments.screens.till.linked.button-linked {"name":"Tablet"}'])
    till.basket.inputs.gallery = { count: 2 }
    await vi.advanceTimersByTimeAsync(150)
    expect(room.sent).toMatchObject([{ rev: 1, by: 'here', inputs: { gallery: { count: 2 } }, sale: null }])
    // What the room kept is this device's own: nothing to pass on.
    room.on(theirs({ rev: 1, by: 'here', inputs: { gallery: { count: 2 } } }), { from: null, kept: true })
    await vi.advanceTimersByTimeAsync(150)
    expect(room.sent).toHaveLength(1)
    // A room that keeps nothing takes this device's sale again.
    room.on(null, { from: null, kept: true })
    expect(room.sent).toHaveLength(2)
  })

  it('takes up a newer sale from another device, with its codes, and ignores an older one', async () => {
    const { till, room } = await linkedTill()
    room.on(theirs({ rev: 2, pricing: { codes: ['FRIEND'], staff: [] } }), { from: 'tablet', kept: false })
    await settle()
    expect([till.basket.inputs.gallery, till.basket.pricing.codes]).toEqual([{ count: 3 }, ['FRIEND']])
    room.on(theirs({ rev: 1, inputs: { gallery: { count: 9 } } }), { from: 'tablet', kept: false })
    await settle()
    expect(till.basket.inputs.gallery).toEqual({ count: 3 })
  })

  it('takes up a payment another device started, and says where it is being taken', async () => {
    const { till, room } = await linkedTill()
    room.on(theirs({ rev: 2, sale: { intentId: 'int_1', by: 'tablet', held: [], splitting: false } }), { from: 'tablet', kept: false })
    await settle()
    expect([till.sale.sale.value?.intentId, till.sale.saleBy.value, till.linked.nameOf(till.sale.saleBy.value)]).toEqual(['int_1', 'tablet', 'Tablet'])
    expect(till.sale.payment.value).toEqual(intent())
  })

  it('asks the seller which sale to keep when the room kept another device\'s while this one has items', async () => {
    const { till, room, stubs } = await linkedTill()
    till.basket.inputs.gallery = { count: 2 }
    room.on(theirs(), { from: null, kept: true })
    await settle()
    expect(till.linked.clash.value?.by).toBe('tablet')
    till.linked.keepMine()
    expect([till.linked.clash.value, room.sent.at(-1)]).toMatchObject([null, { inputs: { gallery: { count: 2 } } }])
    room.on(theirs({ rev: 5 }), { from: null, kept: true })
    await settle()
    till.linked.keepTheirs()
    await settle()
    expect(till.basket.inputs.gallery).toEqual({ count: 3 })
    // A room that kept nothing of note takes this device's sale.
    room.on(theirs({ rev: 6, inputs: {} }), { from: null, kept: true })
    await settle()
    expect(room.sent.at(-1)).toMatchObject({ inputs: { gallery: { count: 3 } } })
    expect(stubs.toasts).toEqual([])
  })

  it('becomes its own till, and links again', async () => {
    const { till, room, stubs } = await linkedTill()
    till.basket.inputs.gallery = { count: 2 }
    till.linked.disconnect()
    expect([till.linked.solo.value, stubs.stored.get('payments.till.solo'), till.basket.inputs.gallery, till.linked.syncLabel.value]).toEqual([true, '1', null, 'payments.screens.till.linked.button-solo'])
    room.on(theirs({ rev: 9 }), { from: 'tablet', kept: false })
    await settle()
    expect(till.basket.inputs.gallery).toBeNull()
    till.linked.linkAgain()
    expect([till.linked.solo.value, stubs.stored.has('payments.till.solo'), room.asked]).toEqual([false, false, 1])
    // Alone in the room, it keeps what it has.
    room.devices.value = [room.devices.value[0]!]
    expect(till.linked.syncLabel.value).toBe('payments.screens.till.linked.button-alone')
    till.basket.inputs.gallery = { count: 1 }
    till.linked.disconnect()
    expect(till.basket.inputs.gallery).toEqual({ count: 1 })
  })

  it('joins another person\'s till with its code, leaves it, and goes back when the pass runs out', async () => {
    const { till, room, stubs } = await linkedTill({ 'POST /api/payments/till/link': { grant: 'g1', name: 'Sam', expiresAt: Date.now() + 60_000 } })
    expect(await till.linked.joinTill('123456')).toBeNull()
    expect([till.linked.joined.value?.name, room.grant?.value, JSON.parse(stubs.stored.get('payments.till.link')!).name]).toEqual(['Sam', 'g1', 'Sam'])
    // News of Sam's session asks after a sale being taken.
    till.basket.inputs.gallery = { count: 2 }
    await vi.advanceTimersByTimeAsync(300)
    await till.sale.takePayment()
    stubs.rooms.filter(r => r.channel === 'payments.session')[1]!.on(null, { from: null, kept: false })
    await settle()
    expect(stubs.calls.at(-1)?.path).toBe('/api/payments/intents/int_1')
    till.linked.leaveTill()
    // This device was taking the payment, so the sale stays with it.
    expect([till.linked.joined.value, stubs.stored.has('payments.till.link'), till.sale.sale.value?.intentId]).toEqual([null, false, 'int_1'])
    till.linked.leaveTill()
    await till.linked.joinTill('123456')
    room.refused.value = true
    await settle()
    expect([till.linked.joined.value, stubs.toasts.at(-1)?.title]).toEqual([null, 'payments.screens.till.linked.ended {"name":"Sam"}'])
    stubs.answers['POST /api/payments/till/link'] = { code: 'payments.link.expired', reason: 'That code has expired.' }
    expect(await till.linked.joinTill('654321')).toBe('That code has expired.')
  })

  it('joins from a code in the address, and keeps a joined till across a reload', async () => {
    const { till, stubs } = await linkedTill({ 'POST /api/payments/till/link': { code: 'payments.link.expired', reason: 'That code has expired.' } }, { link: '123456' })
    await settle()
    expect([stubs.replaced, stubs.toasts.at(-1)?.title]).toEqual([[{}], 'That code has expired.'])
    expect(till.linked.joined.value).toBeNull()
    const again = stubTill(answers(), { link: 'nope' })
    again.stored.set('payments.till.link', JSON.stringify({ grant: 'g1', name: 'Sam', expiresAt: Date.now() + 60_000 }))
    again.stored.set('payments.till.solo', '1')
    const next = makeTill(again)
    mount(again)
    expect([next.till.linked.joined.value?.name, next.till.linked.solo.value, again.calls.some(c => c.path === '/api/payments/till/link')]).toEqual(['Sam', true, false])
    const stale = stubTill(answers())
    stale.stored.set('payments.till.link', JSON.stringify({ grant: 'g1', name: 'Sam', expiresAt: 0 }))
    makeTill(stale)
    mount(stale)
    expect(stale.stored.has('payments.till.link')).toBe(false)
  })

  it('tells another tab in this browser from this one, though they share the device', async () => {
    const { till, room } = await linkedTill()
    room.on(theirs({ rev: 2, by: 'here', page: 'other-tab', sale: { intentId: 'int_1', by: 'here', page: 'other-tab', held: [], splitting: false } }), { from: 'here', kept: false })
    await settle()
    expect([till.sale.sale.value?.intentId, till.sale.saleBy.value, till.linked.nameOf(till.sale.saleBy.value)]).toEqual(['int_1', 'here', 'payments.screens.till.linked.another-tab'])
  })

  it('asks which sale to keep when another tab in this browser holds items too', async () => {
    const { till, room } = await linkedTill()
    till.basket.inputs.gallery = { count: 2 }
    room.on(theirs({ by: 'here', page: 'other-tab' }), { from: null, kept: true })
    await settle()
    expect([till.linked.clash.value?.page, till.basket.inputs.gallery]).toEqual(['other-tab', { count: 2 }])
  })

  it('says when the link is lost for a while, and carries on separately', async () => {
    const { till, room, stubs } = await linkedTill()
    room.connected.value = false
    await vi.advanceTimersByTimeAsync(4000)
    expect(till.linked.adrift.value).toBe(true)
    till.linked.carryOn()
    await settle()
    expect([till.linked.adrift.value, stubs.stored.get('payments.till.solo')]).toEqual([false, '1'])
    for (const fn of stubs.life.unmounted) fn()
  })
})
