// The till's session and place, its basket and totals, and splitting a sale by item, with Nuxt's
// auto-imports stood in for (till-harness).
import { ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { YourSession } from '../../shared/sessions'
import type { Totals } from '../../shared/till'
import { SAVINGS, usePaymentsTillBasket, type TillPanelEntry } from '../../app/composables/usePaymentsTillBasket'
import { usePaymentsTillSession, type TillRefusal } from '../../app/composables/usePaymentsTillSession'
import { destination, usePaymentsTillSplit } from '../../app/composables/usePaymentsTillSplit'
import { mount, openSession, refused, sessionOf, settle, stubTill, type TillStubs } from './till-harness'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('usePaymentsTillSession', () => {
  function place(stubs: TillStubs, start: YourSession) {
    const session = ref<YourSession | null>(start)
    const refusal = ref<TillRefusal | null>(null)
    const counts = { refreshed: 0, news: 0 }
    const opened = sessionOf({ session: openSession('foyer') })
    stubs.answers['POST /api/payments/till/session'] = () => { session.value = opened }
    const p = usePaymentsTillSession({ session, refusal, filled: () => [{ basket: 'bar', input: 1 }], refreshSession: async () => {
      counts.refreshed++
    }, onNews: () => {
      counts.news++
    } })
    return { p, session, refusal, counts }
  }

  it('is usable by someone who may open a session, which waits for the first sale at the default place', async () => {
    const stubs = stubTill()
    const { p, session, counts } = place(stubs, sessionOf({ defaultSpaceId: 'stalls' }))
    mount(stubs)
    expect([p.usable.value, p.open.value, p.nextPlace.value]).toEqual([true, false, 'stalls'])
    // The first sale opens it, with what the panels hold, at this device's place.
    expect(await p.ensureSession()).toBe(true)
    expect(stubs.calls.at(-1)).toMatchObject({ path: '/api/payments/till/session', body: { spaceId: null, panels: [{ basket: 'bar', input: 1 }] } })
    expect(counts.refreshed).toBe(1)
    // News of the session refreshes it and tells the till.
    stubs.rooms[0]!.on(null, { from: null, kept: false })
    expect([counts.refreshed, counts.news]).toEqual([2, 1])
    expect(p.open.value).toBe(true)
    session.value = sessionOf({ mayOpen: false })
    expect(p.usable.value).toBe(false)
  })

  it('follows the open session\'s place, remembers a move on this device, and says when a move is refused', async () => {
    const stubs = stubTill()
    const { p, session, refusal } = place(stubs, sessionOf({ session: openSession('stalls') }))
    mount(stubs)
    expect(stubs.stored.get('payments.till.space')).toBe('stalls')
    expect(await p.ensureSession()).toBe(true)
    session.value = sessionOf({ session: openSession('bar') })
    await settle()
    expect(p.nextPlace.value).toBe('bar')
    await p.move('foyer')
    expect(stubs.calls.at(-1)).toMatchObject({ path: '/api/payments/sessions/ses_1', method: 'PATCH', body: { spaceId: 'foyer' } })
    stubs.answers['PATCH /api/payments/sessions/ses_1'] = refused('payments.session.closed')
    await p.move('stalls')
    expect(refusal.value?.code).toBe('payments.session.closed')
    // With no session open, a move is only remembered.
    session.value = sessionOf()
    await p.move(null)
    expect(stubs.stored.has('payments.till.space')).toBe(false)
  })
})

const bar: TillPanelEntry = { id: 'bar', module: 'bar', label: 'bar.till.label', tab: 'bar.till.tab', icon: 'i-lucide-beer', panel: 'BarTillPanel', livePanel: 'BarLivePanel' }
const tickets: TillPanelEntry = { id: 'tickets', module: 'box-office', label: 'box-office.till.label', tab: 'box-office.till.tab', icon: null, panel: 'BoxOfficeTillPanel', livePanel: null }
const missing: TillPanelEntry = { id: 'gone', module: 'gone', label: 'gone', tab: 'gone', icon: null, panel: 'Nowhere', livePanel: null }
const totals: Totals = { amountMinor: 1100, panels: [{ basket: 'bar', amountMinor: 500, lines: [{ label: 'Ale', amountMinor: 500, quantity: 2 }] }, { basket: 'tickets', amountMinor: 700, lines: [{ label: 'Adult', amountMinor: 700 }] }], savings: [{ label: 'Friends', code: 'FRIEND', amountMinor: 100 }] }

describe('usePaymentsTillBasket', () => {
  let stubs: TillStubs
  beforeEach(() => {
    stubs = stubTill({ 'POST /api/payments/till/summary': totals })
    stubs.components.BarTillPanel = { props: { pricing: Object } }
    stubs.components.BarLivePanel = { props: {} }
    stubs.components.BoxOfficeTillPanel = {}
  })
  function basket(over: { modules?: string[], live?: boolean, locked?: boolean } = {}) {
    const refusal = ref<TillRefusal | null>(null)
    const locked = ref(!!over.locked)
    const b = usePaymentsTillBasket({ loaded: ref({ panels: [bar, tickets, missing] }), modules: () => over.modules, live: () => !!over.live, locked: () => locked.value, refusal })
    return { b, refusal, locked }
  }

  it('offers the panels the layers supply, narrowed to the modules asked for, with pricing only to a panel that takes it', () => {
    const { b } = basket()
    expect(b.panels.value.map(p => [p.id, p.takesPricing])).toEqual([['bar', true], ['tickets', false]])
    expect(basket({ modules: ['bar'], live: true }).b.panels.value.map(p => [p.id, p.takesPricing])).toEqual([['bar', false]])
    b.pricing.codes = ['FRIEND']
    b.pricing.staff = [{ promotionId: 'p1', label: 'Staff', reason: 'Crew' }, { promotionId: 'p2', label: 'Comp' }]
    expect(b.pricingFor(b.panels.value[0])).toEqual({ codes: ['FRIEND'], staff: [{ promotionId: 'p1', reason: 'Crew' }, { promotionId: 'p2' }] })
    expect(b.pricingFor(b.panels.value[1])).toBeUndefined()
  })

  it('asks for the total once the seller pauses, standing in the panels\' own lines meanwhile', async () => {
    vi.useFakeTimers()
    const { b } = basket()
    b.said('bar', { lines: [{ key: 'ale', label: 'Ale', quantity: 2, amountMinor: 500 }], added: { label: 'Ale', undo: () => { b.inputs.bar = null } }, needsReceipt: true, actions: [{ key: 'tab', label: 'Add to tab', run: () => {} }] })
    b.inputs.bar = { lines: 1 }
    await vi.advanceTimersByTimeAsync(0)
    expect([b.stale.value, b.total.value]).toEqual([true, 500])
    await vi.advanceTimersByTimeAsync(300)
    expect([b.stale.value, b.total.value, b.summary.value?.amountMinor]).toEqual([false, 1100, 1100])
    expect(b.summaryOf('tickets')?.amountMinor).toBe(700)
    // The bar's own lines, then the savings at the foot, which the count leaves out.
    expect(b.groups.value.map(g => [g.id, g.lines.length, g.counted])).toEqual([['bar', 1, true], [SAVINGS, 1, false]])
    expect(b.groups.value[1]!.lines[0]).toMatchObject({ label: 'payments.screens.till.saving-code {"label":"Friends","code":"FRIEND"}', amountMinor: -100 })
    expect([b.count.value, b.receiptNeeded.value, b.panelActions.value.length]).toEqual([2, true, 1])
    expect(b.added.value?.label).toBe('Ale')
    b.undoAdded()
    expect([b.added.value, b.inputs.bar]).toEqual([null, null])
  })

  it('shows a panel that says nothing of its lines from the server\'s summary, and keeps the receipt held while a payment is taken', async () => {
    vi.useFakeTimers()
    const { b, locked } = basket()
    b.inputs.tickets = { count: 1 }
    await vi.advanceTimersByTimeAsync(300)
    expect(b.groups.value[0]).toMatchObject({ id: 'tickets', counted: false, lines: [{ label: 'Adult', amountMinor: 700 }] })
    b.held.value = [b.groups.value[0]!]
    locked.value = true
    b.inputs.tickets = { count: 2 }
    await vi.advanceTimersByTimeAsync(300)
    expect(b.shown.value.map(g => g.id)).toEqual(['tickets'])
    expect(stubs.calls.filter(c => c.path === '/api/payments/till/summary')).toHaveLength(1)
  })

  it('says why the total could not be had, empties the panels, and tries a code before adding it', async () => {
    vi.useFakeTimers()
    const { b, refusal } = basket()
    stubs.answers['POST /api/payments/till/summary'] = refused('payments.till.unknown-code')
    b.inputs.bar = { lines: 1 }
    await vi.advanceTimersByTimeAsync(300)
    expect([b.summary.value, refusal.value?.code]).toEqual([null, 'payments.till.unknown-code'])
    stubs.answers['POST /api/payments/till/summary'] = totals
    await b.price({ codes: ['FRIEND'], staff: [] })
    expect([b.pricing.codes, b.summary.value?.amountMinor]).toEqual([['FRIEND'], 1100])
    b.emptyPanels()
    await vi.advanceTimersByTimeAsync(300)
    expect([b.filled.value, b.pricing.codes, b.summary.value, refusal.value]).toEqual([[], [], null, null])
  })
})

describe('usePaymentsTillSplit', () => {
  const summary = ref<Totals | null>({ amountMinor: 1500, panels: [{ basket: 'bar', amountMinor: 1500, lines: [{ label: 'Ale', amountMinor: 1500, quantity: 3 }] }] })

  it('shares the items out between two people, gives a new item to the first, and pays each their own', async () => {
    stubTill()
    const locked = ref(false)
    const shares = ref<{ position: number, amountMinor: number, items: [], paid: boolean }[] | undefined>(undefined)
    const s = usePaymentsTillSplit({ summary, locked: () => locked.value, shares: () => shares.value })
    expect([s.canSplit.value, s.isSplit.value, s.splitsOf()]).toEqual([true, false, undefined])
    s.receiptTo.value = { 0: { email: 'pat@example.com' } }
    s.startSplit(true)
    expect(s.owners.value).toEqual([1, 2, 1])
    expect(s.receiptTo.value).toEqual({ 1: { email: 'pat@example.com' } })
    expect(s.persons.value.map(p => [p.position, p.amountMinor])).toEqual([[1, 1000], [2, 500]])
    expect(s.splitsOf()).toEqual([{ items: [{ basket: 'bar', line: 0, quantity: 2 }] }, { items: [{ basket: 'bar', line: 0, quantity: 1 }] }])
    s.owners.value = [1, 1, 1]
    expect(s.planIncomplete.value).toBe(true)
    summary.value = { amountMinor: 2000, panels: [{ basket: 'bar', amountMinor: 2000, lines: [{ label: 'Ale', amountMinor: 2000, quantity: 4 }] }] }
    await settle()
    expect(s.owners.value).toEqual([1, 1, 1, 1])
    s.paying.value = 1
    expect(s.payingFor.value?.position).toBe(1)
    expect(s.splitOf()).toEqual({ split: 1, receipt: { email: 'pat@example.com' } })
    // Once the sale is made, its people are the server's.
    shares.value = [{ position: 1, amountMinor: 2000, items: [], paid: true }]
    expect(s.persons.value.map(p => p.paid)).toEqual([true])
    s.startSplit(false)
    expect(s.receiptTo.value).toEqual({ 0: { email: 'pat@example.com' } })
  })

  it('names where a receipt goes as the server takes it', () => {
    expect(destination(undefined)).toBeUndefined()
    expect(destination({ accountId: 'acc_1', label: 'Pat' })).toEqual({ accountId: 'acc_1' })
    expect(destination({ email: 'pat@example.com' })).toEqual({ email: 'pat@example.com' })
  })
})
