// The payment being taken at the till: one intent for the total, paid by one way after another until
// it settles, kept on the device so a reload picks it up, and the sale just paid for until the next customer.
import type { Ref } from 'vue'
import type { ReceiptTo } from '../components/PaymentsReceiptTo.vue'
import type { Offer, ReceiptGroup, Share } from '../../shared/till'
import type { TillBasket } from './usePaymentsTillBasket'
import type { TillPlace, TillRefusal } from './usePaymentsTillSession'
import { destination, type TillSplit } from './usePaymentsTillSplit'

// The till's toasts replace one another rather than stacking up.
export const TILL_TOAST = 'payments-till'
export interface TillStatus { state: string, amountMinor: number, currency: string, paidMinor: number, waiting: boolean, splits?: Share[] }
export interface TillSaleRef { intentId: string, amountMinor: number, key: string }
export interface TillResult { kind: 'declined' | 'waiting' | 'handoff', url?: string }
export interface TillFinished { intentId: string, amountMinor: number, changeMinor: number, panels: string[], split: boolean, receiptSent: boolean }
export interface TillMoney { currency: Readonly<Ref<string>>, money: (minor: number) => string, toMinor: (major: number) => number, toMajor: (minor: number) => number }

/** The sale's own state, made first so the basket and the split can ask whether one is being taken. */
export function tillSaleState() {
  return {
    sale: ref<TillSaleRef | null>(null),
    /** The device that started the payment being taken, where it was not this one. */
    saleBy: ref<string | null>(null),
    saleKey: ref(crypto.randomUUID()),
    taking: ref(false),
    payment: ref<TillStatus | null>(null),
    result: ref<TillResult | null>(null),
    changeMinor: ref(0),
    offered: ref<{ methods: Offer[] } | null>(null),
    /** The way to pay picked, by its key. */
    choice: ref<string | undefined>(undefined),
    /** The sale just paid for, shown until the next customer. */
    finished: ref<TillFinished | null>(null),
  }
}
export type TillSaleState = ReturnType<typeof tillSaleState>

export interface TillSaleOptions {
  state: TillSaleState
  basket: TillBasket
  split: TillSplit
  place: TillPlace
  refreshSession: () => Promise<unknown>
  refusal: Ref<TillRefusal | null>
  money: TillMoney
  /** Whether the receipt sits beside the panels rather than in a sheet. */
  beside: () => boolean
  settled: (paid: { intentId: string, amountMinor: number }) => void
}

// What a payment being taken is for, kept on this device so a reload (or a tablet that went to sleep)
// picks it up as it was: the receipt's lines, what was in the panels, and whether it is split.
const SALE_KEY = 'payments.till.sale'
interface Kept { intentId: string, inputs: Record<string, unknown>, held: ReceiptGroup[], splitting: boolean }
const readKept = () => JSON.parse(localStorage.getItem(SALE_KEY) ?? 'null') as Kept | null
export function kept(intentId: string): Kept | null {
  try {
    const found = readKept()
    return found?.intentId === intentId ? found : null
  }
  catch { return null }
}
/** The sale this device is taking: its id, null for none, or undefined where storage cannot say. */
export function keptSale(): string | null | undefined {
  try { return readKept()?.intentId ?? null }
  catch { return undefined }
}
export function forget() {
  try { localStorage.removeItem(SALE_KEY) }
  catch { /* nothing kept */ }
}
/** A plain copy of the receipt's lines, without the steppers. */
export const plain = (list: ReceiptGroup[]): ReceiptGroup[] => list.map(g => ({ ...g, note: g.note ? { text: g.note.text, icon: g.note.icon } : null, lines: g.lines.map(l => ({ key: l.key, label: l.label, detail: l.detail, quantity: l.quantity, amountMinor: l.amountMinor })) }))

function useTillKeep(o: TillSaleOptions) {
  const { panels, inputs, held } = o.basket
  function keep() {
    if (!o.state.sale.value) return
    const kept: Kept = {
      intentId: o.state.sale.value.intentId,
      inputs: Object.fromEntries(panels.value.flatMap(p => (inputs[p.id] === null || inputs[p.id] === undefined ? [] : [[p.id, inputs[p.id]]]))),
      held: held.value ?? [],
      splitting: o.split.splitting.value,
    }
    try { localStorage.setItem(SALE_KEY, JSON.stringify(kept)) }
    catch { /* storage refused: a reload shows the payment without its lines */ }
  }
  watch(o.split.splitting, () => keep())
  return { keep }
}

/** Makes the sale for the receipt's total, opening the seller's session if none is open. */
function useTillTake(o: TillSaleOptions, keep: () => void) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { sale, saleKey, taking, payment, result, offered } = o.state
  const { summary, filled, pricing, pricingOf, groups, held } = o.basket
  type Splits = ReturnType<TillSplit['splitsOf']>
  const sell = (shown: number, splits: Splits) => $api<{ intentId: string, amountMinor: number }>('/api/payments/till/sale', { method: 'POST', body: { panels: filled.value, splits, receipt: splits ? undefined : destination(o.split.receiptTo.value[0]), pricing: pricingOf(pricing), expectedTotalMinor: shown }, headers: { 'idempotency-key': saleKey.value } })
  // A session that closed itself while the till sat quiet is opened again, and the sale made in it.
  async function sellInSession(shown: number, splits: Splits) {
    try {
      return await sell(shown, splits)
    }
    catch (e) {
      if (toRefusal(e).code !== 'payments.session.none') throw e
      await o.refreshSession()
      if (!await o.place.ensureSession()) throw e
      saleKey.value = crypto.randomUUID()
      return await sell(shown, splits)
    }
  }
  async function takePayment() {
    if (!summary.value || summary.value.amountMinor <= 0) return
    const shown = summary.value.amountMinor
    taking.value = true
    o.refusal.value = null
    try {
      if (!o.place.open.value && !await o.place.ensureSession()) return
      // A split sale says who pays for which items; the server works out each person's amount.
      const made = await sellInSession(shown, o.split.splitsOf())
      held.value = plain(groups.value)
      sale.value = { ...made, key: crypto.randomUUID() }
      payment.value = { state: 'open', amountMinor: made.amountMinor, currency: o.money.currency.value, paidMinor: 0, waiting: false }
      result.value = null
      keep()
      if (!offered.value) offered.value = await $api<{ methods: Offer[] }>('/api/payments/till/methods')
    }
    catch (e) {
      o.refusal.value = toRefusal(e)
    }
    finally {
      taking.value = false
    }
  }
  // The ways to pay are asked for on arrival so the receipt can offer them at once. Where they cannot
  // be had yet, the receipt keeps one "take payment" button, which asks again and says why.
  async function loadMethods() {
    if (offered.value || !o.place.usable.value) return
    try { offered.value = await $api<{ methods: Offer[] }>('/api/payments/till/methods') }
    catch { /* asked again when a payment is taken, which shows the refusal */ }
  }
  onMounted(loadMethods)
  watch(o.place.usable, loadMethods)
  return { takePayment }
}

/** How a sale ends (paid, cancelled, or given back), and the one just paid for until the next customer. */
function useTillEnds(o: TillSaleOptions, polling: { stop: () => void }, pickedUp: { id?: string | number }) {
  const { t } = useT()
  const toast = useToast()
  const { sale, saleBy, saleKey, payment, result, changeMinor, choice, finished } = o.state
  const { money } = o.money
  function reset() {
    polling.stop()
    forget()
    if (pickedUp.id !== undefined) toast.remove(pickedUp.id)
    pickedUp.id = undefined
    o.basket.held.value = null
    o.split.splitting.value = false
    o.basket.added.value = null
    sale.value = null
    saleBy.value = null
    payment.value = null
    result.value = null
    choice.value = undefined
    o.split.paying.value = null
    o.split.receiptTo.value = {}
    saleKey.value = crypto.randomUUID()
  }
  // What the panels show, such as how many tickets are left, and the session strip are asked again
  // once a sale has ended, however it ended.
  const afterSale = () => { void refreshNuxtData() }
  // A receipt asked for after paying.
  const afterTo = ref<ReceiptTo | undefined>()
  function done() {
    const paid = sale.value!
    const change = changeMinor.value
    const sold = o.basket.filled.value.map(f => f.basket)
    const split = o.split.isSplit.value
    const receiptSent = !split && !!o.split.receiptTo.value[0]
    reset()
    afterSale()
    o.basket.emptyPanels()
    // The sale stays on the receipt, and each panel that sold something shows what it made, until the
    // seller moves on to the next customer (till proposal, "after the sale").
    finished.value = { intentId: paid.intentId, amountMinor: paid.amountMinor, changeMinor: change, panels: sold, split, receiptSent }
    afterTo.value = undefined
    // Where the receipt is a sheet, what was paid and any change are said at once as well.
    if (!o.beside()) toast.add({ title: t('payments.screens.till.paid', { amount: money(paid.amountMinor) }), description: change > 0 ? t('payments.screens.till.change', { amount: money(change) }) : undefined, color: 'success' })
    o.settled({ intentId: paid.intentId, amountMinor: paid.amountMinor })
  }
  function undone() {
    reset()
    afterSale()
    o.basket.emptyPanels()
    toast.add({ id: TILL_TOAST, title: t('payments.screens.till.unfulfilled'), description: t('payments.screens.till.unfulfilled-help'), color: 'error' })
  }
  function ended() {
    reset()
    afterSale()
    toast.add({ id: TILL_TOAST, title: t('payments.screens.till.cancelled'), color: 'neutral' })
    void o.basket.sum()
  }
  const nextCustomer = () => { finished.value = null }
  // Starting the next sale moves on from the last.
  watch(() => o.basket.filled.value.length, (now) => { if (now) finished.value = null })
  const settledFor = (id: string) => (finished.value?.panels.includes(id) ? finished.value.intentId : null)
  return { reset, afterSale, afterTo, done, undone, ended, nextCustomer, settledFor }
}

/** Asks the server how the payment being taken stands, and moves the sale on to match. */
function useTillCheck(o: TillSaleOptions, ends: ReturnType<typeof useTillEnds>, polling: { stop: () => void }) {
  const { $api } = useNuxtApp()
  const { t } = useT()
  const toast = useToast()
  const { sale, payment, result, changeMinor, choice } = o.state
  const { money } = o.money
  // Before a payment is started, a split is worked out against the receipt's total.
  const due = computed(() => (payment.value ? payment.value.amountMinor - payment.value.paidMinor : o.basket.total.value))
  // A part is paid and the rest is still due: say what was taken and any change, and start the next way afresh.
  function partTaken(amountMinor: number) {
    const change = changeMinor.value
    polling.stop()
    result.value = null
    toast.add({ id: TILL_TOAST, title: t('payments.screens.till.part-paid', { amount: money(amountMinor), due: money(due.value) }), description: change > 0 ? t('payments.screens.till.change', { amount: money(change) }) : undefined, color: 'success' })
    changeMinor.value = 0
    choice.value = undefined
    o.split.paying.value = null
  }
  async function check() {
    if (!sale.value) return
    const asked = sale.value.intentId
    const before = payment.value?.paidMinor ?? 0
    const now = await $api<TillStatus>(`/api/payments/intents/${asked}` as string)
    // Asked twice at once, as by news and the timer: the first answer may already have ended the sale.
    if (sale.value?.intentId !== asked) return
    payment.value = now
    if (now.state === 'succeeded') return ends.done()
    if (now.state === 'unfulfilled') return ends.undone()
    if (now.state !== 'open') return ends.ended()
    if (now.paidMinor > before) return partTaken(now.paidMinor - before)
    if (!now.waiting && result.value?.kind === 'waiting') result.value = { kind: 'declined' }
  }
  return { due, check }
}

const POLL_EVERY = 3000 // not-policy: how often the screen asks while a reader is busy
function useTillPolling(check: () => Promise<void>) {
  let polling: ReturnType<typeof setInterval> | undefined
  function poll() {
    clearInterval(polling)
    polling = setInterval(() => { check().catch(() => {}) }, POLL_EVERY)
  }
  function stop() {
    clearInterval(polling)
    polling = undefined
  }
  onBeforeUnmount(stop)
  return { poll, stop }
}

interface ResumeParts { ends: ReturnType<typeof useTillEnds>, poll: () => void, pickedUp: { id?: string | number } }
/** A sale picked up again from its payment: after a reload, from a linked device, or back from another app. */
function useTillResume(o: TillSaleOptions, parts: ResumeParts) {
  const { $api } = useNuxtApp()
  const { t } = useT()
  const toast = useToast()
  const { toRefusal } = useRefusal()
  const { sale, payment, result, offered, finished } = o.state
  const { money } = o.money
  const { ends } = parts
  // Back from SumUp, the address and the linked room can both pick up the same sale; the second finish
  // would find the panels already emptied and lose the after-sale panel.
  const resuming = new Set<string>()
  /** What this device kept of the sale: its lines, what was in the panels, and any split under way. */
  function restore(intentId: string) {
    const was = kept(intentId)
    if (!was) return
    o.basket.held.value = was.held
    for (const p of o.basket.panels.value) {
      if (p.id in was.inputs) o.basket.inputs[p.id] = was.inputs[p.id]
    }
    o.split.splitting.value = was.splitting
  }
  /** What the app or the reload said, once the payment is known to be still open. */
  function tell(now: TillStatus, said: string) {
    if (now.waiting) {
      result.value = { kind: 'waiting' }
      parts.poll()
    }
    // The note that a payment was picked up after a reload, taken away once that payment has ended.
    else if (said === 'reload') parts.pickedUp.id = toast.add({ id: `${TILL_TOAST}-picked-up`, title: t('payments.screens.till.picked-up', { amount: money(now.amountMinor - now.paidMinor) }), description: t('payments.screens.till.picked-up-help'), color: 'warning' }).id
    else if (said === 'linked') return
    else if (said === 'succeeded') toast.add({ id: TILL_TOAST, title: t('payments.screens.session.handoff.succeeded'), description: t('payments.screens.till.due', { amount: money(now.amountMinor - now.paidMinor) }), color: 'success' })
    else if (said === 'failed') result.value = { kind: 'declined' }
    else toast.add({ id: TILL_TOAST, title: t('payments.screens.session.handoff.unknown'), description: t('payments.screens.session.handoff.unknown-help'), color: 'warning' })
  }
  async function resume(intentId: string, said: string) {
    if (resuming.has(intentId) || finished.value?.intentId === intentId) return
    resuming.add(intentId)
    try {
      const now = await $api<TillStatus>(`/api/payments/intents/${intentId}` as string)
      if (finished.value?.intentId === intentId) return
      restore(intentId)
      sale.value = { intentId, amountMinor: now.amountMinor, key: crypto.randomUUID() }
      payment.value = now
      if (now.state === 'open' && !offered.value) offered.value = await $api<{ methods: Offer[] }>('/api/payments/till/methods')
      if (now.state === 'succeeded') return ends.done()
      if (now.state === 'unfulfilled') return ends.undone()
      if (now.state !== 'open') return ends.ended()
      tell(now, said)
    }
    catch (e) {
      o.refusal.value = toRefusal(e)
    }
    finally {
      resuming.delete(intentId)
    }
  }
  return { resume }
}

/** On arrival: a sale handed back in the address by another app, or one this device left open, is picked up. */
function useTillPickUp(o: TillSaleOptions, resume: (intentId: string, said: string) => Promise<void>) {
  const route = useRoute()
  const router = useRouter()
  onMounted(() => {
    const { intent, result: said, attempt, ...rest } = route.query
    if (typeof intent === 'string' && typeof said === 'string' && attempt) {
      void router.replace({ query: rest })
      if (o.place.session.value?.session) void resume(intent, said)
      return
    }
    // A sale this device left open, such as by a reload, is picked up again; another device's is left to it.
    const mine = keptSale()
    const left = mine === undefined ? o.place.session.value?.openSales?.[0] : o.place.session.value?.openSales?.find(s => s.intentId === mine)
    if (left) void resume(left.intentId, 'reload')
    else if (mine) forget()
  })
}

/** A receipt asked for after paying, sent for the sale just paid for. */
function useTillSendAfter(o: TillSaleOptions, afterTo: Ref<ReceiptTo | undefined>) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { finished } = o.state
  const sending = ref(false)
  async function sendAfter() {
    if (!finished.value || !afterTo.value) return
    sending.value = true
    o.refusal.value = null
    try {
      await $api(`/api/payments/intents/${finished.value.intentId}/receipt` as string, { method: 'POST', body: { receipt: destination(afterTo.value) } })
      finished.value = { ...finished.value, receiptSent: true }
    }
    catch (e) {
      o.refusal.value = toRefusal(e)
    }
    finally {
      sending.value = false
    }
  }
  return { sending, sendAfter }
}

export function usePaymentsTillSale(o: TillSaleOptions) {
  const { keep } = useTillKeep(o)
  const { takePayment } = useTillTake(o, keep)
  const pickedUp: { id?: string | number } = {}
  // The ends and the check need each other: a payment that settles ends the sale, which stops the asking.
  const polling = useTillPolling(() => check())
  const ends = useTillEnds(o, polling, pickedUp)
  const { due, check } = useTillCheck(o, ends, polling)
  const { resume } = useTillResume(o, { ends, poll: polling.poll, pickedUp })
  useTillPickUp(o, resume)
  const paidInPart = computed(() => (o.state.payment.value?.paidMinor ?? 0) > 0)
  return { ...o.state, ...ends, ...useTillSendAfter(o, ends.afterTo), keep, takePayment, due, check, poll: polling.poll, stopPolling: polling.stop, resume, paidInPart }
}

export type TillSale = ReturnType<typeof usePaymentsTillSale>
