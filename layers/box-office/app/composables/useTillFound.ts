// A booking found at the till by what the buyer shows (R-3, R-4, R-5, BO-30): changed to who came,
// split so one of a group pays now, confirmed when nothing is left to pay. Shared by injection.
import type { ComputedRef, InjectionKey, Ref } from 'vue'
import type { TillPass } from '../components/BoxOfficeTillPasses.vue'
import { typesInSeveralSections } from '../../shared/sections'
import { tillKey, type TillPerformance, type TillRow } from './useTillCounter'
import type { TillRefusal } from './useTillPasses'

export interface TillOrderLine { id: string, performanceId: string, bandId: string, ticketTypeId: string, ticketType: string, amountMinor: number, admittedAt: number | null, free?: 'comp' | 'pass' | null }
export interface TillOrder { orderId: string, reference: string, state: 'reserved' | 'awaiting_payment' | 'confirmed' | 'cancelled' | 'expired', released: boolean, currency: string, totalMinor: number, amountDueMinor: number, intentId: string | null, buyer: string | null, accountId?: string | null, scannedLineId?: string | null, performance: { title: string, startsAt: number } | null, lines: TillOrderLine[] }

export const TILL_COMP = 'complimentary'

interface Options {
  refusal: Ref<TillRefusal | null>
  performances: Ref<TillPerformance[]>
  admit: Ref<boolean>
  /** No booking by what was typed: it may be a pass, whose entry joins the walk-up sale. */
  pass: { look: (text: string) => Promise<TillPass | null>, found: (pass: TillPass) => void }
  /** Each search puts away what the last free booking said. */
  onSearch: () => void
  /** The site's money, awaited by the panel (Finance's useMoney). */
  money: (minor: number, currency?: string) => string
}

/** Splitting: one of a group pays for their own tickets now, and the rest stay reserved. */
function useTillSplit(order: Ref<TillOrder | null>, act: (fn: () => Promise<unknown>, again?: boolean) => Promise<boolean>, find: (text: string) => Promise<void>) {
  const { $api } = useNuxtApp()
  const splitting = ref(false)
  const picked = ref<string[]>([])
  const rest = ref<{ reference: string, amountMinor: number, currency: string } | null>(null)
  function togglePicked(lineId: string, on: boolean | 'indeterminate') {
    picked.value = on === true ? [...picked.value, lineId] : picked.value.filter(id => id !== lineId)
  }
  function stopSplitting() {
    splitting.value = false
    picked.value = []
  }
  async function split() {
    const from = order.value
    if (!from || !picked.value.length) return
    await act(async () => {
      const made = await $api<{ reference: string, remainingMinor: number }>(`/api/box-office/orders/${from.orderId}/split` as string, { method: 'POST', body: { lineIds: picked.value } })
      rest.value = { reference: from.reference, amountMinor: made.remainingMinor, currency: from.currency }
      stopSplitting()
      await find(made.reference)
    }, false)
  }
  return { splitting, picked, rest, togglePicked, stopSplitting, split }
}

/** Removing or retyping a ticket offers Undo, through the same amend route (Box office review, U1). A ticket
 *  removed comes back only while its seat is free; a comp or a pass's entry has none, since Undo would sell it. */
function useTillUndo(order: Ref<TillOrder | null>, amend: (body: Record<string, unknown>) => Promise<boolean>, find: (text: string) => Promise<void>, rows: ComputedRef<TillRow[]>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { offer } = useUndo()
  async function undoAmend(at: TillOrder, body: Record<string, unknown>) {
    try {
      await $api(`/api/box-office/orders/${at.orderId}/amend` as string, { method: 'POST', body })
    }
    catch (e) {
      if (!toRefusal(e).code.startsWith('box-office.capacity.')) throw e
      throw Object.assign(new Error('seat gone'), { data: { code: 'box-office.capacity.seat-gone', reason: 'box-office.screens.panel.undo.seat-gone' } })
    }
    finally {
      if (order.value?.orderId === at.orderId) await find(at.reference)
    }
  }
  async function removeLine(line: TillOrderLine) {
    const at = order.value
    if (!at || !await amend({ remove: [line.id] })) return
    const putBack = { add: [{ bandId: line.bandId, ticketTypeId: line.ticketTypeId, quantity: 1 }] }
    offer(t('box-office.screens.panel.undo.removed', { type: line.ticketType }), line.free ? undefined : () => undoAmend(at, putBack))
  }
  async function retypeLine(line: TillOrderLine, ticketTypeId: string) {
    const at = order.value
    if (!at || !await amend({ retype: [{ lineId: line.id, ticketTypeId }] })) return
    const type = rows.value.find(r => r.bandId === line.bandId && r.ticketTypeId === ticketTypeId)?.ticketType ?? ''
    offer(t('box-office.screens.panel.undo.retyped', { type }), () => undoAmend(at, { retype: [{ lineId: line.id, ticketTypeId: line.ticketTypeId }] }))
  }
  return { removeLine, retypeLine }
}

/** Adding a ticket to the booking found, named by its type, with its section only where the type is sold in several. */
function useTillAdd(rows: ComputedRef<TillRow[]>, amend: (body: Record<string, unknown>) => Promise<boolean>, money: Options['money']) {
  const { t } = useT()
  const sections = computed(() => typesInSeveralSections(rows.value))
  const addChoices = computed(() => rows.value.map(r => ({ value: tillKey(r), label: !sections.value.has(r.ticketTypeId)
    ? t('box-office.screens.panel.row-whole', { type: r.ticketType, price: money(r.amountMinor) })
    : t('box-office.screens.panel.row', { band: r.band, type: r.ticketType, price: money(r.amountMinor) }) })))
  const adding = ref<string | undefined>(undefined)
  function addTicket() {
    const row = rows.value.find(r => tillKey(r) === adding.value)
    if (row) void amend({ add: [{ bandId: row.bandId, ticketTypeId: row.ticketTypeId, quantity: 1 }] })
  }
  return { addChoices, adding, addTicket }
}

export function useTillFound(o: Options) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { money } = o
  const { dateTime } = useDates()
  const { toRefusal } = useRefusal()
  const query = ref('')
  const order = ref<TillOrder | null>(null)
  // Several bookings found under one name: the seller picks the right one.
  const matches = ref<TillOrder[]>([])
  const searched = ref(false)
  const busy = ref(false)
  const about = (f: TillOrder) => [f.buyer, f.performance ? `${f.performance.title}, ${dateTime(f.performance.startsAt)}` : null].filter(Boolean).join(' · ')
  const rows = computed(() => o.performances.value.find(p => p.performanceId === order.value?.lines[0]?.performanceId)?.rows ?? [])

  async function find(text = query.value) {
    if (!text.trim()) return
    await act(async () => {
      const found = await $api<{ orders: TillOrder[] }>('/api/box-office/desk/orders', { query: { q: text } })
      o.onSearch()
      const pass = found.orders.length ? null : await o.pass.look(text)
      if (pass) {
        clear()
        o.pass.found(pass)
        return
      }
      matches.value = found.orders.length > 1 ? found.orders : []
      order.value = found.orders.length === 1 ? found.orders[0]! : null
      searched.value = true
    }, false)
  }
  /** One change to the booking found, which is then found again to show what it is now. */
  async function act(fn: () => Promise<unknown>, again = true): Promise<boolean> {
    const reference = order.value?.reference
    busy.value = true
    o.refusal.value = null
    try {
      await fn()
      if (again && reference) await find(reference)
      return true
    }
    catch (e) {
      o.refusal.value = toRefusal(e)
      return false
    }
    finally {
      busy.value = false
    }
  }
  const post = (path: string, body: Record<string, unknown> = {}) => act(() => $api(`/api/box-office/orders/${order.value!.orderId}/${path}` as string, { method: 'POST', body }))
  const amend = (body: Record<string, unknown>) => post('amend', body)
  // A reservation released unpaid, whose buyer has come after all: reserved again if seats are free.
  const reinstate = () => post('reinstate')
  // A reservation left with nothing to pay is confirmed here: the till's ways to pay need an amount.
  const confirmFree = () => post('confirm-free', { admit: o.admit.value })
  // A payment started elsewhere and never finished: cancelling it puts the reservation back, to pay here.
  const cancelPending = () => act(() => $api(`/api/payments/intents/${order.value!.intentId}/cancel` as string, { method: 'POST', body: {} }))

  // The price shows under each choice in the list; the box shows the name, with the line's price beside it.
  const typesFor = (line: TillOrderLine) => [
    ...rows.value.filter(r => r.bandId === line.bandId).map(r => ({ value: r.ticketTypeId, label: r.ticketType, description: money(r.amountMinor) })),
    { value: TILL_COMP, label: t('box-office.screens.panel.comp.option'), description: money(0) },
  ]
  // A swap to Complimentary asks why, as every comp does, then makes that ticket free on the same seat.
  const compLine = ref<TillOrderLine | null>(null)
  const { removeLine, retypeLine } = useTillUndo(order, amend, find, rows)
  function retype(line: TillOrderLine, value: string) {
    if (value === TILL_COMP) compLine.value = line
    else void retypeLine(line, value)
  }
  const { addChoices, adding, addTicket } = useTillAdd(rows, amend, money)

  const splitter = useTillSplit(order, act, find)
  const { rest, stopSplitting } = splitter

  function clear() {
    stopSplitting()
    rest.value = null
    order.value = null
    matches.value = []
    searched.value = false
    query.value = ''
  }

  return { query, order, matches, searched, busy, rows, about, find, removeLine, reinstate, confirmFree, cancelPending, typesFor, compLine, retype, addChoices, adding, addTicket, ...splitter, clear }
}

export type TillFound = ReturnType<typeof useTillFound>
export const TILL_FOUND: InjectionKey<TillFound> = Symbol('box-office.till-found')
export const injectTillFound = (): TillFound => inject(TILL_FOUND)!
