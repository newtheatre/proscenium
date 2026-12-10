// The bar till's sale (S2, BarTillPanel): what is added goes on the till's receipt (the `receipt`
// event), and the basket as the server takes it is the panel's value; the bar sale is written only when payment starts.
import { ref, watch } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { receiptEmail } from '../../server/input'
import { useBarTillBasket, useBarTillKeep, type AgeAnswer, type BarTillBasket, type Refused, type Said } from './useBarTillBasket'
import type { BarTillCatalogue, Choice, Discount, Entry, Item, Menu } from './useBarTillCatalogue'

export interface Receipt {
  lines: { key: string, label: string, detail?: string, quantity: number, amountMinor: number, more: () => void, fewer: () => void }[]
  note: { text: string, icon: string, action: { label: string, run: () => void } } | null
  added: { label: string, undo: () => void } | null
}
export interface Tab { id: string, kind: 'staff' | 'floating', name: string | null, totalMinor: number }
export interface SaleOptions {
  menu: Ref<Menu | null>
  catalogue: BarTillCatalogue
  locked: () => boolean
  money: (minor: number) => string
  reasonOf: (id: string) => string
  tell: { value: (value: Record<string, unknown> | null) => void, receipt: (receipt: Receipt) => void }
}

// The question, opened by the first line that needs an age check (the product itself, or something
// picked on it), holding what to add once answered; or from the receipt to change the answer.
function useBarTillPrompt(menu: Ref<Menu | null>, state: BarTillBasket) {
  const prompt = ref<{ entry: Entry | null, quantity: number } | null>(null)
  const ask = (entry: Entry | null, quantity: number) => { prompt.value = { entry, quantity } }
  function needsPrompt(entry: Entry, quantity: number): boolean {
    if (!menu.value?.ageCheck.enabled || !entry.restricted || state.answer.value || quantity <= 0) return false
    ask(entry, quantity)
    return true
  }
  return { prompt, ask, needsPrompt }
}

/** The bar's lines for the till's receipt, the age answer to keep on it, and what was last added. */
function useBarTillReceipt(o: SaleOptions, state: BarTillBasket, ask: (entry: null, quantity: 0) => void, undoLast: () => void) {
  const { t } = useT()
  const { label, detailOf } = o.catalogue
  return (set: (entry: Entry, quantity: number) => void): Receipt => {
    const lastEntry = state.last.value ? state.basket.value.get(state.last.value) : undefined
    const answer = state.restricted.value && state.answer.value
    return {
      lines: state.lines.value.map(l => ({
        key: l.key,
        label: l.item.product,
        // Two or more of a line say what one costs.
        detail: [detailOf(l), l.quantity > 1 ? t('bar.desk.each', { count: l.quantity, amount: o.money(l.unitMinor) }) : '', l.discount ? t('bar.desk.discount.shown', { amount: o.money(l.discount.amountMinor), reason: o.reasonOf(l.discount.reasonTermId) }) : ''].filter(Boolean).join(' · ') || undefined,
        quantity: l.quantity,
        amountMinor: state.netOf(l),
        more: () => set(l, l.quantity + 1),
        fewer: () => set(l, l.quantity - 1),
      })),
      note: answer
        ? {
            text: answer === 'not_needed'
              ? t('bar.desk.answer.over', { age: o.menu.value?.ageCheck.challengeAge ?? 25 })
              : state.idType.value ? t('bar.desk.answer.id', { id: t(`bar.desk.id-types.${state.idType.value}`) }) : t('bar.desk.answer.checked'),
            icon: 'i-lucide-shield-check',
            action: { label: t('bar.desk.answer.change'), run: () => ask(null, 0) },
          }
        : null,
      added: lastEntry ? { label: label(lastEntry.item), undo: undoLast } : null,
    }
  }
}

// A bar tab being settled (BAR-25) stands in the panel instead of a basket: the till shows its lines
// from the server's summary and takes one payment for its whole total.
function useBarTillSettling(o: SaleOptions, sale: { clear: () => void, send: () => void, said: (value: Record<string, unknown> | null) => void }) {
  const { t } = useT()
  const settling = ref<Tab | null>(null)
  // A floating tab's receipt address (BAR-28) goes with the settle once it is a valid one.
  const receiptTo = ref('')
  function settleValue() {
    const tab = settling.value!
    const typed = receiptTo.value.trim()
    const email = tab.kind === 'floating' && receiptEmail.safeParse(typed).success ? typed : undefined
    return { outletId: o.menu.value!.outletId, tabId: tab.id, expectedTotalMinor: tab.totalMinor, ...(email ? { email } : {}) }
  }
  watchDebounced(receiptTo, () => {
    if (!settling.value || !o.menu.value || o.locked()) return
    sale.said(settleValue())
  }, { debounce: 300 })
  function settleTab(tab: Tab) {
    if (!o.menu.value) return
    sale.clear()
    settling.value = tab
    receiptTo.value = ''
    o.tell.receipt({ lines: [], note: { text: t('bar.tabs.settling', { name: tab.name ?? '' }), icon: 'i-lucide-notebook-pen', action: { label: t('bar.tabs.stop-settling'), run: stopSettling } }, added: null })
    sale.said(settleValue())
  }
  function stopSettling() {
    settling.value = null
    sale.send()
  }
  return { settling, receiptTo, settleTab }
}

export function useBarTillSale(o: SaleOptions) {
  const { t } = useT()
  const toast = useToast()
  const state = useBarTillBasket(o.menu, o.catalogue)
  // The customer being served: what they avoid, and a refusal, which stands until the seller starts a
  // new customer or their sale is paid. While it does, nothing age-restricted can be added.
  const avoid = ref<string[]>([])
  const refused = ref<Refused | null>(null)
  const keeper = useBarTillKeep(o.menu, state, { avoid, refused })
  watch([avoid, refused], keeper.keep, { deep: true })
  const { prompt, ask, needsPrompt } = useBarTillPrompt(o.menu, state)
  const receipt = useBarTillReceipt(o, state, ask, undoLast)
  const said = (value: Record<string, unknown> | null) => o.tell.value(value)
  // The basket as last sent, for "Add to tab" (BarTabCharge), which charges it instead of paying.
  const sentBasket = ref<Record<string, unknown> | null>(null)
  const tab = useBarTillSettling(o, { clear, send, said })
  function send() {
    o.tell.receipt(receipt(set))
    keeper.keep()
    const value = state.value()
    sentBasket.value = value
    said(value)
  }
  function set(entry: Entry, quantity: number) {
    if (o.locked()) return
    const had = state.basket.value.get(entry.key)?.quantity ?? 0
    if (quantity > had && entry.restricted && refused.value) {
      toast.add({ id: 'bar-till', title: t('bar.desk.refused.blocked'), description: t('bar.desk.refused.help'), color: 'error', icon: 'i-lucide-ban' })
      return
    }
    if (!had && needsPrompt(entry, quantity)) return
    const next = new Map(state.basket.value)
    if (quantity <= 0) next.delete(entry.key)
    else {
      const capped = Math.min(quantity, 99) // not-policy: one line's quantity, as the server caps it
      // Fewer of a discounted line never leaves more off it than it costs.
      const discount = entry.discount && { ...entry.discount, amountMinor: Math.min(entry.discount.amountMinor, entry.unitMinor * capped) }
      next.set(entry.key, { ...entry, quantity: capped, discount })
    }
    state.basket.value = next
    if (quantity > had) state.last.value = entry.key
    else if (state.last.value === entry.key) state.last.value = null
    if (!state.restricted.value) forgetAnswer()
    send()
  }
  function add(i: Item, picks: Choice[] = []) {
    if (tab.settling.value) {
      toast.add({ title: t('bar.tabs.settling-first', { name: tab.settling.value.name ?? '' }), color: 'warning' })
      return
    }
    const entry = state.basket.value.get(o.catalogue.keyOf(i, picks)) ?? o.catalogue.entryOf(i, picks, 0)
    set(entry, entry.quantity + 1)
  }
  function forgetAnswer() {
    state.answer.value = null
    state.idType.value = null
  }
  function clear() {
    avoid.value = []
    state.basket.value = new Map()
    forgetAnswer()
    state.last.value = null
    send()
  }
  function undoLast() {
    const entry = state.last.value ? state.basket.value.get(state.last.value) : undefined
    state.last.value = null
    if (entry) set(entry, entry.quantity - 1)
  }
  const ends = useBarTillSaleEnds(o, state, { prompt, set, send, clear, settling: tab.settling, refused })
  const customer = useBarTillCustomer(o, state, { keeper, send, clear, forgetAnswer, settling: tab.settling, refused, adopt: ends.adopt })
  return { ...state, ...tab, avoid, refused, prompt, ask, sentBasket, set, add, ...customer, ...ends }
}

interface CustomerParts { keeper: ReturnType<typeof useBarTillKeep>, send: () => void, clear: () => void, forgetAnswer: () => void, settling: Ref<Tab | null>, refused: Ref<Refused | null>, adopt: (value: Said) => void }

/** The customer's sale from the menu arriving to the till emptying the panel, and a refusal recorded on the way. */
function useBarTillCustomer(o: SaleOptions, state: BarTillBasket, sale: CustomerParts) {
  /** The outlet's menu has arrived: a sale given from elsewhere is taken up, else one a reload left, else an empty basket. */
  function open(given: Said | null) {
    if (given && given.outletId === o.menu.value?.outletId) {
      sale.keeper.skip()
      sale.adopt(given)
    }
    else if (sale.keeper.restore()) sale.send()
    else sale.clear()
  }
  /** The till emptied the panel. A paid sale ends the customer, and with them any refusal; clearing by hand does not. */
  function emptied(paid: boolean) {
    // A tab that was being settled is no longer in the sale.
    sale.settling.value = null
    if (paid) sale.refused.value = null
    if (state.basket.value.size) {
      state.clientKey.value = crypto.randomUUID()
      sale.clear()
    }
  }
  // Only the restricted lines: the rest of the sale carries on, and the register ties the refusal to
  // it by the basket's key. The whole sale: nothing carries on, so there is nothing to tie it to.
  function recordRefusal(reason: string, carriesOn: boolean) {
    state.last.value = null
    sale.refused.value = { at: Date.now(), reason }
    if (carriesOn) {
      state.basket.value = new Map([...state.basket.value].filter(([, e]) => !e.restricted))
      sale.forgetAnswer()
      sale.send()
    }
    else if (state.lines.value.length) {
      // Refusing the whole sale empties it, and the next basket is a new one.
      sale.clear()
      state.clientKey.value = crypto.randomUUID()
    }
  }
  return { open, emptied, recordRefusal }
}

export type BarTillSale = ReturnType<typeof useBarTillSale>

interface SaleParts { prompt: Ref<{ entry: Entry | null, quantity: number } | null>, set: (entry: Entry, quantity: number) => void, send: () => void, clear: () => void, settling: Ref<Tab | null>, refused: Ref<Refused | null> }

/** Answering the age question, a discount, a sale taken up from elsewhere, and starting the next basket. */
function useBarTillSaleEnds(o: SaleOptions, state: BarTillBasket, sale: SaleParts) {
  function answerPrompt(outcome: AgeAnswer, shown: string | null = null) {
    const pending = sale.prompt.value!
    sale.prompt.value = null
    state.answer.value = outcome
    state.idType.value = shown
    if (pending.entry) sale.set(pending.entry, pending.quantity)
    else sale.send()
  }
  function applyDiscount(key: string, discount: Discount | null) {
    const entry = state.basket.value.get(key)
    if (!entry || o.locked()) return
    state.basket.value = new Map(state.basket.value).set(key, { ...entry, discount: discount ?? undefined })
    sale.send()
  }
  /** Takes up a sale made on a linked device (linked tills) or recalled: its lines, its key and its age check. */
  function adopt(value: Said) {
    if (!o.menu.value || value.outletId !== o.menu.value.outletId || !Array.isArray(value.lines)) return
    state.fill(value.lines.map(l => ({ variantId: l.variantId, picks: l.choices ?? [], quantity: l.quantity, discount: l.discount })))
    sale.settling.value = null
    state.clientKey.value = value.clientKey
    state.answer.value = value.ageCheck ?? null
    state.idType.value = value.idType ?? null
    state.last.value = null
    sale.send()
  }
  /** A new basket with a new key, for the same customer: any refusal still stands. */
  function newSale() {
    state.clientKey.value = crypto.randomUUID()
    sale.clear()
  }
  /** The seller says the refused customer has gone: the refusal stops standing and a new basket starts. */
  function newCustomer() {
    sale.refused.value = null
    newSale()
  }
  return { answerPrompt, applyDiscount, adopt, newSale, newCustomer }
}
