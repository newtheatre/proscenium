// The state of the payment being taken at the till, its shapes, and what this device keeps of it.
// Only usePaymentsTillSale and its steps write the state; everything else reads it through the sale.
import type { Ref } from 'vue'
import type { Offer, ReceiptGroup, Share } from '../../shared/till'
import type { TillBasket } from './usePaymentsTillBasket'
import type { TillPlace, TillRefusal } from './usePaymentsTillSession'
import type { TillSplit } from './usePaymentsTillSplit'

// The till's toasts replace one another rather than stacking up.
export const TILL_TOAST = 'payments-till'
export interface TillStatus { state: string, amountMinor: number, currency: string, paidMinor: number, waiting: boolean, splits?: Share[] }
export interface TillSaleRef { intentId: string, amountMinor: number, key: string }
export interface TillResult { kind: 'declined' | 'waiting' | 'handoff', url?: string }
export interface TillFinished { intentId: string, amountMinor: number, changeMinor: number, panels: string[], split: boolean, receiptSent: boolean }
/** What the seller says of the way to pay picked, sent with the payment. */
export interface TillPaySaid {
  /** Cash, or a way the seller vouches for, rather than one a provider takes. */
  attested: boolean
  /** An attested payment went through; false records one that was declined. */
  succeeded: boolean
  tenderedMinor?: number
  note?: string
  readerId?: string
  contactless: boolean
  /** Where another app sends the seller back to. */
  returnTo: string
}
export type TillNext = { kind: 'redirect' | 'handoff', url: string } | { kind: 'client-secret', secret: string } | { kind: 'waiting-for-reader' | 'none' }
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
export const SALE_KEY = 'payments.till.sale'
export interface Kept { intentId: string, inputs: Record<string, unknown>, held: ReceiptGroup[], splitting: boolean }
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
/** How a sale ends, for the steps that end one. */
export interface TillEnds { reset: () => void, afterSale: () => void, undone: () => void, ended: () => void }
