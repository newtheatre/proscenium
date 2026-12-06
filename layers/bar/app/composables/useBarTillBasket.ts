// The bar till's basket (BarTillPanel): a line a size and its choices, in the order they were first
// added, with the seller's answer to the age question, asked once for the basket.
import type { BarTillCatalogue, Choice, Discount, Entry, Menu } from './useBarTillCatalogue'

export type AgeAnswer = 'not_needed' | 'id_checked'
/** A refusal standing for the customer: when, and the reason pressed. */
export interface Refused { at: number, reason: string }
/** A sale as the panel says it to the till, and as a linked device or a parked sale gives it back. */
export interface Said { outletId: string, clientKey: string, lines: { variantId: string, quantity: number, choices?: Choice[], discount?: Discount }[], ageCheck?: AgeAnswer | null, idType?: string }

export function useBarTillBasket(menu: Ref<Menu | null>, catalogue: BarTillCatalogue) {
  // Different choices on the same size are different lines.
  const basket = ref<Map<string, Entry>>(new Map())
  const clientKey = ref<string>(crypto.randomUUID())
  const lines = computed(() => [...basket.value.values()])
  // A line's amount less a seller's discount on it (BAR-17); promotions are the till's.
  const netOf = (l: Entry) => l.unitMinor * l.quantity - (l.discount?.amountMinor ?? 0)
  const total = computed(() => lines.value.reduce((s, l) => s + netOf(l), 0))
  const answer = ref<AgeAnswer | null>(null)
  const idType = ref<string | null>(null)
  const restricted = computed(() => lines.value.some(l => l.restricted))
  const idTypes = computed(() => menu.value?.ageCheck.idTypes ?? [])
  const ageUnanswered = computed(() => !!menu.value?.ageCheck.enabled && restricted.value && !answer.value)
  // What was last added, for the till's undo.
  const last = ref<string | null>(null)
  /** Lines given back (a reload, a linked device), as this menu prices them; a size no longer sold is left out. */
  function fill(given: { variantId: string, picks: Choice[], quantity: number, discount?: Discount }[]) {
    const items = catalogue.itemsById()
    const next = new Map<string, Entry>()
    for (const l of given) {
      const item = items.get(l.variantId)
      if (!item) continue
      const entry = catalogue.entryOf(item, l.picks, l.quantity, l.discount)
      next.set(entry.key, entry)
    }
    basket.value = next
  }
  /** The basket as the server takes it, or null while it is empty. */
  function value() {
    if (!lines.value.length || !menu.value) return null
    const id = answer.value === 'id_checked' && idType.value && idTypes.value.length ? { idType: idType.value } : {}
    return {
      outletId: menu.value.outletId,
      clientKey: clientKey.value,
      lines: lines.value.map(l => ({ variantId: l.item.variantId, quantity: l.quantity, ...(l.picks.length ? { choices: l.picks } : {}), ...(l.discount ? { discount: l.discount } : {}) })),
      expectedTotalMinor: total.value,
      ...(restricted.value && answer.value ? { ageCheck: answer.value, ...id } : {}),
    }
  }
  return { basket, clientKey, lines, netOf, total, answer, idType, restricted, idTypes, ageUnanswered, last, fill, value }
}

export type BarTillBasket = ReturnType<typeof useBarTillBasket>

const KEPT = 'bar.till.basket'
const KEEP_FOR = 2 * 60 * 60 * 1000 // not-policy: how long a basket left by a reload is brought back
interface Kept { at: number, outletId: string, clientKey: string, lines: { variantId: string, picks: Choice[], quantity: number, discount?: Discount }[], answer: AgeAnswer | null, idType: string | null, refused: Refused | null, avoid: string[] }

// The basket is kept in this tab's storage as it changes, so reloading the page (such as while a
// payment is being taken) brings it back with its key, its age answer, what is avoided and any refusal.
export function useBarTillKeep(menu: Ref<Menu | null>, state: BarTillBasket, kept: { avoid: Ref<string[]>, refused: Ref<Refused | null> }) {
  let restored = false
  function keep() {
    if (!menu.value) return
    const now: Kept = { at: Date.now(), outletId: menu.value.outletId, clientKey: state.clientKey.value, lines: state.lines.value.map(l => ({ variantId: l.item.variantId, picks: l.picks, quantity: l.quantity, discount: l.discount })), answer: state.answer.value, idType: state.idType.value, refused: kept.refused.value, avoid: kept.avoid.value }
    try {
      sessionStorage.setItem(KEPT, JSON.stringify(now))
    }
    catch {
      // Storage blocked: a reload starts an empty basket.
    }
  }
  /** Brings back the basket a reload left, once, when it is for this outlet and recent. */
  function restore(): boolean {
    if (restored || !menu.value) return false
    restored = true
    let found: Kept | null
    try {
      found = JSON.parse(sessionStorage.getItem(KEPT) ?? 'null') as Kept | null
    }
    catch {
      return false
    }
    if (!found || found.outletId !== menu.value.outletId || Date.now() - found.at > KEEP_FOR) return false
    state.fill(found.lines)
    state.clientKey.value = found.clientKey
    state.answer.value = found.answer
    state.idType.value = found.idType
    kept.refused.value = found.refused
    kept.avoid.value = found.avoid ?? []
    return true
  }
  /** A sale taken up from elsewhere stands instead of anything a reload left. */
  const skip = () => { restored = true }
  return { keep, restore, skip }
}
