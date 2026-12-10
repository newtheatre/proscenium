// Linked tills: what a device does with the sale its room passes it, decided from what both hold and
// nothing else, so every case can be read and tested here. usePaymentsTillLink carries the answer out.
import type { ReceiptGroup } from './till'

export interface SharedSale { rev: number, by: string, /** The tab on that device: one browser's tabs share its device id. */ page?: string, inputs: Record<string, unknown>, pricing: { codes: string[], staff: { promotionId: string, label: string, reason?: string }[] }, sale: { intentId: string, by: string, page?: string, held: ReceiptGroup[], splitting: boolean } | null }
/** This tab's side: its device's name in the room, its own name among that device's tabs, the place it has reached, what it holds and the sale it last finished. */
export interface LinkedTill { id: string, page: string, solo: boolean, rev: number, mine: SharedSale, finished: string | null }
/**
 * What to do, and the place to note first. `shared` is what the room and this device now agree on; empty
 * when they do not, so the next sharing is sent. `settles` ends a question put to the seller.
 */
export interface Reconciled { act: 'ignore' | 'share' | 'ask' | 'take', mark?: { rev: number, shared: string }, settles?: true }

/** What a sale holds, without who said it or when: two devices with the same have nothing to pass on. */
export const contentOf = (s: SharedSale) => JSON.stringify([s.inputs, s.pricing, s.sale?.intentId ?? null, s.sale?.splitting ?? false])
// A sale sent before tabs were told apart names no tab: it is taken as this tab's own.
export const isHere = (from: { by: string, page?: string }, device: string, page: string) => from.by === device && (from.page ?? page) === page
const holds = (s: SharedSale) => Object.keys(s.inputs).length > 0 || !!s.sale
const later = (theirs: SharedSale, me: LinkedTill) => Math.max(me.rev, theirs.rev)

/** Taking the room's sale, unless it is one this device has just finished, such as on return from SumUp. */
function take(theirs: SharedSale, me: LinkedTill): Reconciled {
  if (theirs.sale && theirs.sale.intentId === me.finished) return { act: 'share', mark: { rev: later(theirs, me), shared: '' }, settles: true }
  return { act: 'take', mark: { rev: theirs.rev, shared: contentOf(theirs) }, settles: true }
}

/** What the room kept, against what a device holds as it arrives. */
function arriving(theirs: SharedSale, me: LinkedTill): Reconciled {
  if (contentOf(me.mine) === contentOf(theirs)) return { act: 'ignore', mark: { rev: later(theirs, me), shared: contentOf(theirs) } }
  if (!holds(theirs)) return { act: 'share', mark: { rev: later(theirs, me), shared: '' } }
  // Both have something, and a payment cannot be set aside: the seller chooses.
  if (holds(me.mine) && !isHere(theirs, me.id, me.page) && !theirs.sale && !me.mine.sale) return { act: 'ask' }
  return me.mine.sale ? { act: 'ignore' } : take(theirs, me)
}

/** `kept` is the room's own copy, handed to a device as it arrives; otherwise another device has just said it. */
export function reconcile(theirs: SharedSale | null, kept: boolean, me: LinkedTill): Reconciled {
  if (me.solo) return { act: 'ignore' }
  // The room keeps nothing: what this device holds becomes the linked sale.
  if (!theirs) return kept ? { act: 'share', mark: { rev: me.rev, shared: '' } } : { act: 'ignore' }
  if (kept) return arriving(theirs, me)
  if (theirs.rev < me.rev || (theirs.rev === me.rev && `${theirs.by} ${theirs.page ?? ''}` <= `${me.id} ${me.page}`)) return { act: 'ignore' }
  return take(theirs, me)
}

/** The seller's answer to `ask`. */
export function answered(keep: 'mine' | 'theirs', theirs: SharedSale, me: LinkedTill): Reconciled {
  return keep === 'theirs' ? take(theirs, me) : { act: 'share', mark: { rev: later(theirs, me), shared: '' }, settles: true }
}
