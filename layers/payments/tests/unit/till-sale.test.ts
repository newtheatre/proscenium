// The till's sale from the receipt to the money: making it, paying by each kind of way, splitting it,
// cancelling or giving back, and picking it up again after a reload or a hand-off to another app.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { injectPaymentsTill, type PaymentsTill } from '../../app/composables/usePaymentsTill'
import { forget, kept, keptSale, plain } from '../../app/composables/usePaymentsTillSaleState'
import { answers, bar, cash, intent, makeTill, mount, openSession, other, programmes, reader, refused, sessionOf, settle, stubTill } from './till-harness'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

async function filled(till: PaymentsTill, count = 2) {
  till.basket.inputs.gallery = { count }
  await vi.advanceTimersByTimeAsync(300)
}

describe('a sale paid by cash', () => {
  it('is made with one press, takes the cash handed over, and stays on the receipt until the next customer', async () => {
    vi.useFakeTimers()
    const stubs = stubTill(answers({
      'POST /api/payments/intents/int_1/attest': { settled: true, unfulfilled: false, changeMinor: 400 },
      'GET /api/payments/intents/int_1': intent({ state: 'succeeded', paidMinor: 600 }),
    }))
    const { till, settled } = makeTill(stubs)
    mount(stubs)
    await settle()
    expect(till.payment.methods.value.map(m => m.method)).toEqual(['card_reader', 'cash', 'other_attested'])
    expect(till.payment.methodLabel(cash)).toBe('payments.screens.till.method.cash')
    await filled(till)
    expect(till.payment.payable.value).toBe(true)
    await till.payment.payWith(cash)
    expect(stubs.calls.find(c => c.path === '/api/payments/till/sale')?.body).toMatchObject({ panels: [{ basket: 'gallery', input: { count: 2 } }], expectedTotalMinor: 600 })
    expect([till.sale.sale.value?.intentId, till.payment.chosen.value?.method, till.sheet.value]).toEqual(['int_1', 'cash', true])
    expect(kept('int_1')?.held[0]?.id).toBe('gallery')
    expect(till.payment.quickTender.value).toEqual([1000, 2000, 5000])
    till.payment.tender(1000)
    expect(till.payment.change.value).toBe(400)
    await till.payment.pay()
    expect(stubs.calls.find(c => c.path.endsWith('/attest'))?.body).toMatchObject({ method: 'cash', tenderedMinor: 1000 })
    expect(till.sale.finished.value).toMatchObject({ intentId: 'int_1', changeMinor: 400, panels: ['gallery'], split: false, receiptSent: false })
    expect(settled).toEqual([{ intentId: 'int_1', amountMinor: 600 }])
    expect([till.basket.inputs.gallery, keptSale(), till.sale.settledFor('gallery'), till.sale.settledFor('bar')]).toEqual([null, null, 'int_1', null])
    expect(stubs.toasts.at(-1)?.title).toContain('payments.screens.till.paid')
    // A receipt asked for after paying.
    till.sale.afterTo.value = { email: 'pat@example.com' }
    await till.sale.sendAfter()
    expect(stubs.calls.at(-1)).toMatchObject({ path: '/api/payments/intents/int_1/receipt', body: { receipt: { email: 'pat@example.com' } } })
    expect(till.sale.finished.value?.receiptSent).toBe(true)
    till.sale.nextCustomer()
    expect(till.sale.finished.value).toBeNull()
  })

  it('says what part was taken and what is still due, and notes what an "other" payment was', async () => {
    vi.useFakeTimers()
    const stubs = stubTill(answers({
      'POST /api/payments/intents/int_1/attest': { settled: false, unfulfilled: false, changeMinor: 0 },
      'GET /api/payments/intents/int_1': intent({ paidMinor: 200 }),
    }))
    const { till } = makeTill(stubs)
    mount(stubs)
    await filled(till)
    await till.payment.payWith(other)
    till.payment.otherNote.value = ' Voucher 12 '
    await till.payment.pay()
    expect(stubs.calls.find(c => c.path.endsWith('/attest'))?.body).toMatchObject({ method: 'other_attested', note: 'Voucher 12', succeeded: true })
    expect(stubs.toasts.at(-1)?.title).toContain('payments.screens.till.part-paid')
    expect([till.payment.chosen.value, till.sale.paidInPart.value, till.sale.due.value]).toEqual([undefined, true, 400])
    // Said not to have gone through: declined, and asked after.
    await till.payment.choose(other)
    stubs.answers['POST /api/payments/intents/int_1/attest'] = { settled: false, unfulfilled: true, changeMinor: 0 }
    await till.payment.pay(false)
    expect(stubs.toasts.at(-1)?.title).toBe('payments.screens.till.unfulfilled')
    expect(till.sale.sale.value).toBeNull()
  })
})

describe('a sale paid on a reader or another app', () => {
  it('waits for the reader, asking after it, and says when it was declined', async () => {
    vi.useFakeTimers()
    const stubs = stubTill(answers({ 'POST /api/payments/intents/int_1/start': { next: { kind: 'waiting-for-reader' }, state: 'pending', settled: false, unfulfilled: false } }))
    const { till } = makeTill(stubs)
    mount(stubs)
    await filled(till)
    // A reader of its own needs nothing more from the seller, so it starts at once.
    await till.payment.payWith(reader)
    expect(till.payment.readerId.value).toBe('r1')
    till.payment.contactless.value = true
    await till.payment.pay()
    expect(stubs.calls.filter(c => c.path.endsWith('/start')).map(c => c.body)).toMatchObject([{ readerId: 'r1', returnTo: '/live/till' }, { readerId: 'r1', contactless: true }])
    expect([till.payment.waiting.value, till.payment.waitingActions.value.length]).toEqual([true, 1])
    stubs.answers['GET /api/payments/intents/int_1'] = intent({ waiting: false })
    await vi.advanceTimersByTimeAsync(3000)
    expect(till.sale.result.value).toEqual({ kind: 'declined' })
    await till.payment.waitingActions.value[0]!.onClick!({} as MouseEvent)
    // Back to the ways, to try another.
    till.payment.back()
    expect(till.payment.chosen.value).toBeUndefined()
  })

  it('hands off to the provider\'s app, takes a payment that settled at once, and says when it failed', async () => {
    vi.useFakeTimers()
    const assigned: string[] = []
    vi.stubGlobal('window', { location: { assign: (url: string) => assigned.push(url) } })
    const stubs = stubTill(answers({ 'POST /api/payments/intents/int_1/start': { next: { kind: 'handoff', url: 'sumupmerchant://pay' }, state: 'pending', settled: false, unfulfilled: false } }))
    const { till } = makeTill(stubs)
    mount(stubs)
    await filled(till)
    await till.payment.payWith(reader)
    expect([assigned, till.sale.result.value?.kind, till.payment.waitingActions.value.length]).toEqual([['sumupmerchant://pay'], 'handoff', 2])
    stubs.answers['POST /api/payments/intents/int_1/start'] = { next: { kind: 'none' }, state: 'failed', settled: false, unfulfilled: false }
    await till.payment.pay()
    expect(till.sale.result.value).toEqual({ kind: 'declined' })
    stubs.answers['POST /api/payments/intents/int_1/start'] = refused('payments.reader.busy')
    await till.payment.pay()
    expect(till.refusal?.value?.code).toBe('payments.reader.busy')
    stubs.answers['POST /api/payments/intents/int_1/start'] = { next: { kind: 'none' }, state: 'succeeded', settled: true, unfulfilled: false }
    stubs.answers['GET /api/payments/intents/int_1'] = intent({ state: 'succeeded', paidMinor: 600 })
    await till.payment.pay()
    await settle()
    expect(till.sale.finished.value?.intentId).toBe('int_1')
  })

  it('ends a sale the provider says was not fulfilled, and one ended elsewhere', async () => {
    vi.useFakeTimers()
    const stubs = stubTill(answers({ 'POST /api/payments/intents/int_1/start': { next: { kind: 'none' }, state: 'failed', settled: false, unfulfilled: true } }))
    const { till } = makeTill(stubs)
    mount(stubs)
    await filled(till)
    await till.payment.payWith(reader)
    await till.payment.pay()
    expect(stubs.toasts.at(-1)?.title).toBe('payments.screens.till.unfulfilled')
    await filled(till, 3)
    await till.sale.takePayment()
    stubs.answers['GET /api/payments/intents/int_1'] = intent({ state: 'cancelled' })
    // News of the session asks after the sale.
    stubs.rooms[0]!.on(null, { from: null, kept: false })
    await settle()
    expect(stubs.toasts.at(-1)?.title).toBe('payments.screens.till.cancelled')
  })
})

describe('making the sale', () => {
  it('opens the session with the first sale, and again when it closed itself meanwhile', async () => {
    vi.useFakeTimers()
    let sales = 0
    const stubs = stubTill(answers())
    const { till, session } = makeTill(stubs, { session: sessionOf() })
    stubs.answers['POST /api/payments/till/session'] = () => { session.value = sessionOf({ session: openSession() }) }
    stubs.answers['POST /api/payments/till/sale'] = () => {
      if (++sales > 1) return { intentId: 'int_1', amountMinor: 600 }
      session.value = sessionOf()
      return refused('payments.session.none')
    }
    mount(stubs)
    await filled(till)
    await till.sale.takePayment()
    expect(stubs.calls.filter(c => c.path === '/api/payments/till/session')).toHaveLength(2)
    expect(till.sale.sale.value?.intentId).toBe('int_1')
  })

  it('says why a sale could not be made, and offers no way to pay before the total is known', async () => {
    vi.useFakeTimers()
    const stubs = stubTill(answers({ 'POST /api/payments/till/sale': refused('payments.till.total-changed'), 'GET /api/payments/till/methods': refused('payments.none') }))
    const { till, refusal } = makeTill(stubs)
    mount(stubs)
    await settle()
    expect(till.payment.methods.value).toEqual([])
    await till.sale.takePayment()
    expect(stubs.calls.some(c => c.path === '/api/payments/till/sale')).toBe(false)
    await filled(till)
    await till.payment.payWith(cash)
    expect([refusal.value?.code, till.sale.sale.value]).toEqual(['payments.till.total-changed', null])
  })
})

describe('a split sale', () => {
  it('makes the sale with the plan when the first person pays, and takes each person\'s share', async () => {
    vi.useFakeTimers()
    const stubs = stubTill(answers({
      'POST /api/payments/intents/int_1/attest': { settled: false, unfulfilled: false, changeMinor: 0 },
      'GET /api/payments/intents/int_1': intent({ paidMinor: 300, splits: [{ position: 1, amountMinor: 300, items: [], paid: false }, { position: 2, amountMinor: 300, items: [], paid: true }] }),
    }))
    const { till } = makeTill(stubs)
    mount(stubs)
    await filled(till)
    till.split.startSplit(true)
    till.split.receiptTo.value = { 2: { accountId: 'acc_pat', label: 'Pat' } }
    await till.payment.payPerson(2, cash)
    expect(stubs.calls.find(c => c.path === '/api/payments/till/sale')?.body).toMatchObject({ splits: [{ items: [{ basket: 'gallery', line: 0, quantity: 1 }] }, { items: [{ basket: 'gallery', line: 0, quantity: 1 }] }], receipt: undefined })
    expect(till.payment.taken.value).toBe(300)
    await till.payment.pay()
    expect(stubs.calls.find(c => c.path.endsWith('/attest'))?.body).toMatchObject({ split: 2, receipt: { accountId: 'acc_pat' } })
    expect(till.split.persons.value.map(p => p.paid)).toEqual([false, true])
    expect(kept('int_1')?.splitting).toBe(true)
  })

  it('stops the first person paying when the sale cannot be made', async () => {
    vi.useFakeTimers()
    const stubs = stubTill(answers({ 'POST /api/payments/till/sale': refused('payments.till.total-changed') }))
    const { till } = makeTill(stubs)
    mount(stubs)
    await filled(till)
    till.split.startSplit(true)
    await till.payment.payPerson(1, cash)
    expect([till.split.paying.value, till.sale.sale.value]).toEqual([null, null])
  })
})

describe('ending a sale before it is paid', () => {
  it('cancels, emptying the basket only when the box is left ticked, and gives back what was taken', async () => {
    vi.useFakeTimers()
    const stubs = stubTill(answers({ 'POST /api/payments/intents/int_1/give-back': { handedBack: [{ amountMinor: 300 }], sent: [{ amountMinor: 100 }], unconfirmed: 1 } }))
    const { till } = makeTill(stubs)
    mount(stubs)
    await filled(till)
    await till.sale.takePayment()
    stubs.confirmations.answer = false
    await till.payment.cancel()
    expect(till.sale.sale.value?.intentId).toBe('int_1')
    stubs.confirmations.answer = { ticked: false }
    await till.payment.cancel()
    expect([till.sale.sale.value, till.basket.inputs.gallery]).toEqual([null, { count: 2 }])
    await till.sale.takePayment()
    stubs.confirmations.answer = { ticked: true }
    stubs.answers['POST /api/payments/intents/int_1/cancel'] = refused('payments.intent.settled')
    await till.payment.cancel()
    expect(till.refusal.value?.code).toBe('payments.intent.settled')
    stubs.confirmations.answer = true
    await till.payment.giveBack()
    expect(stubs.toasts.at(-1)?.description).toBe('payments.screens.till.given-back-by-hand {"amount":"£3.00"} payments.screens.till.given-back-to-card {"amount":"£1.00"} payments.screens.till.given-back-unconfirmed')
    expect([till.sale.sale.value, till.basket.inputs.gallery]).toEqual([null, null])
    stubs.answers['POST /api/payments/intents/int_1/give-back'] = refused('payments.intent.gone')
    await till.payment.giveBack()
    await filled(till)
    await till.sale.takePayment()
    await till.payment.giveBack()
    expect(till.refusal.value?.code).toBe('payments.intent.gone')
  })

  it('clears the basket at once and offers it back', async () => {
    vi.useFakeTimers()
    const stubs = stubTill(answers())
    const { till } = makeTill(stubs)
    mount(stubs)
    await filled(till)
    till.basket.pricing.codes = ['FRIEND']
    till.clearAll()
    expect([till.basket.inputs.gallery, till.basket.pricing.codes]).toEqual([null, []])
    await stubs.offers[0]!.undo()
    expect([till.basket.inputs.gallery, till.basket.pricing.codes]).toEqual([{ count: 2 }, ['FRIEND']])
  })
})

describe('picking a sale up again', () => {
  it('after the SumUp app sends the seller back, with what the app said', async () => {
    const stubs = stubTill(answers(), { intent: 'int_1', result: 'failed', attempt: 'att_1', panel: 'bar' })
    const { till } = makeTill(stubs, { live: true, panels: [programmes, bar] })
    mount(stubs)
    await settle()
    expect(stubs.replaced).toEqual([{ panel: 'bar' }])
    expect([till.sale.sale.value?.intentId, till.sale.result.value]).toEqual(['int_1', { kind: 'declined' }])
    // Live mode draws the panels as tabs, opened at the one asked for.
    expect([till.tabbed.value, till.tab.value, till.tabs.value.map(t => t.value)]).toEqual([true, 'bar', ['gallery', 'bar']])
    for (const said of ['succeeded', 'unknown', 'linked']) {
      till.sale.letGo()
      await till.sale.resume('int_1', said)
    }
    expect(stubs.toasts.map(t => t.title)).toEqual(['payments.screens.session.handoff.succeeded', 'payments.screens.session.handoff.unknown'])
  })

  it('after a reload, with what this device kept of it, until it ends', async () => {
    const stubs = stubTill(answers())
    stubs.stored.set('payments.till.sale', JSON.stringify({ intentId: 'int_1', inputs: { gallery: { count: 2 } }, held: plain([{ id: 'gallery', label: 'Gallery', icon: null, counted: true, note: { text: 'Checked', icon: 'i-lucide-check', action: { label: 'Change', run: () => {} } }, lines: [{ key: 'p', label: 'Programme', quantity: 2, amountMinor: 600, more: () => {} }] }]), splitting: false }))
    const { till } = makeTill(stubs, { session: sessionOf({ session: openSession(), openSales: [{ intentId: 'int_2', amountMinor: 100 }, { intentId: 'int_1', amountMinor: 600 }] }) })
    mount(stubs)
    await settle()
    expect([till.sale.sale.value?.intentId, till.basket.inputs.gallery, till.basket.shown.value[0]?.note]).toEqual(['int_1', { count: 2 }, { text: 'Checked', icon: 'i-lucide-check' }])
    expect(stubs.toasts.at(-1)?.title).toContain('payments.screens.till.picked-up')
    await till.sale.cancel(false)
    expect(stubs.removed).toEqual(['payments-till-picked-up'])
  })

  it('leaves another device\'s sale to it, forgets one that has gone, and finishes one that settled meanwhile', async () => {
    const stubs = stubTill(answers({ 'GET /api/payments/intents/int_1': intent({ waiting: true }), 'GET /api/payments/intents/int_3': intent({ state: 'succeeded' }), 'GET /api/payments/intents/int_4': intent({ state: 'unfulfilled' }), 'GET /api/payments/intents/int_5': refused('core.not-found') }))
    stubs.stored.set('payments.till.sale', JSON.stringify({ intentId: 'int_9', inputs: {}, held: [], splitting: false }))
    const { till } = makeTill(stubs, { session: sessionOf({ session: openSession(), openSales: [{ intentId: 'int_1', amountMinor: 600 }] }) })
    mount(stubs)
    await settle()
    expect([till.sale.sale.value, keptSale()]).toEqual([null, null])
    await till.sale.resume('int_1', 'reload')
    expect([till.sale.result.value, till.payment.waiting.value]).toEqual([{ kind: 'waiting' }, true])
    till.sale.letGo()
    await till.sale.resume('int_3', 'reload')
    expect(till.sale.finished.value?.intentId).toBe('int_3')
    await till.sale.resume('int_3', 'reload')
    await till.sale.resume('int_4', 'reload')
    await till.sale.resume('int_5', 'reload')
    expect(till.refusal.value?.code).toBe('core.not-found')
    expect([kept('int_x'), (forget(), keptSale())]).toEqual([null, null])
  })

  it('shares the till with its parts by injection', () => {
    const stubs = stubTill(answers())
    const { till } = makeTill(stubs)
    vi.stubGlobal('inject', () => till)
    expect(injectPaymentsTill()).toBe(till)
  })
})
