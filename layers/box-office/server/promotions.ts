// Tickets priced through Payments' pricing (the unified promotions design): each ticket goes in at
// its list price, with what a promotion may narrow it by, and comes back with its saving, which the
// order line keeps. Box office never learns what priced it. A ticket's saving stands while its seat's
// claim does, so a seat given back gives its use back (contributions/promotions.target/ticket.ts).
import { all, useContext, type UnitView } from '#kit'
import { getPerformance } from '#modules/core'
import { describeSavings, moveSavings, priceSale, pricesWithoutCode, redeemSale, type PricedSale, type PricingItem } from '#modules/payments'

export const TICKET_KIND = 'box-office.ticket'
export const PASS_KIND = 'box-office.pass'

/** Ticket types whose price is already reduced for who the buyer is: a requirement, a concession or proof. */
async function reducedTypes(): Promise<Set<string>> {
  const rows = await all<{ id: string }>(`SELECT id FROM box_office_ticket_types
    WHERE (requirement_refs IS NOT NULL AND requirement_refs <> '[]') OR kind = 'concession' OR (proof_note IS NOT NULL AND proof_note <> '')`)
  return new Set(rows.map(r => r.id))
}

export interface PricedTickets {
  /** What comes off each line, in the lines' order. */
  discounts: number[]
  /** What comes off each pass sold, in the passes' order. A pass's entries are never discounted. */
  passDiscounts: number[]
  priced: PricedSale
}

/** A pass sold in the same sale, at its price before any promotion. */
export interface PassToPrice { passTypeId: string, passPriceId: string, listMinor: number, reduced: boolean }

/**
 * Prices one performance's tickets, one line apiece, and any passes sold with them, with any code
 * the buyer gave. A code that cannot be used is refused, saying why. `preview` prices each line as if it were alone.
 */
export async function priceTickets(performanceId: string, lines: readonly { bandId: string, ticketTypeId: string, amountMinor: number }[], options: { channel: 'online' | 'till', code?: string, preview?: boolean, passes?: readonly PassToPrice[] }): Promise<PricedTickets> {
  const { channel, preview = false, passes = [] } = options
  const typed = options.code?.trim()
  // Most sales have no code and nothing that applies on its own: one read says so, and they sell at list prices.
  if (!typed && !await pricesWithoutCode(channel)) return unpriced(lines.length, passes.length)
  // Online, the one asking is the buyer; the till does not know who is buying.
  const buyer = channel === 'online' ? useContext().actor.accountId ?? null : null
  const items = [...await ticketItems(performanceId, lines), ...passItems(passes)]
  return pricedTickets(lines, await priceSale({ channel, preview, buyer, codes: typed ? [typed] : [], items }), passes.length)
}

/** What an automatic offer brings a ticket to before checkout, under its label and its limit for one order. */
export interface TicketOffer { amountMinor: number, label: string, most: number | null }

/**
 * The automatic offers the visitor would get on each price, each ticket as if alone, by `bandId ticketTypeId`.
 * A whole-sale offer (a multi-buy, an amount off the sale) shows only at checkout. Reads only.
 */
export async function offersOn(performanceId: string, prices: readonly { bandId: string, ticketTypeId: string, amountMinor: number }[]): Promise<Map<string, TicketOffer>> {
  const each = prices.filter(p => p.amountMinor > 0)
  if (!each.length) return new Map()
  const { discounts, priced } = await priceTickets(performanceId, each, { channel: 'online', preview: true })
  const applied = new Map(priced.applied.map(a => [a.promotionId, a]))
  const out = new Map<string, TicketOffer>()
  each.forEach((p, i) => {
    const best = priced.savings.filter(s => s.key === String(i)).sort((a, b) => b.minor - a.minor)[0]
    const offer = best && applied.get(best.promotionId)
    if (offer && discounts[i]! > 0) out.set(`${p.bandId} ${p.ticketTypeId}`, { amountMinor: p.amountMinor - discounts[i]!, label: offer.label, most: offer.maxPerSale })
  })
  return out
}

/** Passes sold, as items to price after the tickets, keyed `pass:<place>`. */
export const passItems = (passes: readonly PassToPrice[]): PricingItem[] => passes.map((p, i) => ({
  key: `pass:${i}`, kind: PASS_KIND, listMinor: p.listMinor, quantity: 1, reduced: p.reduced, facts: { passTypeId: p.passTypeId, passPriceId: p.passPriceId },
}))

/** One performance's tickets as items to price, one line apiece, keyed by the line's place. Reads only. */
export async function ticketItems(performanceId: string, lines: readonly { bandId: string, ticketTypeId: string, amountMinor: number }[]): Promise<PricingItem[]> {
  const [performance, reduced] = await Promise.all([getPerformance(performanceId), reducedTypes()])
  return lines.map((l, i) => ({
    key: String(i), kind: TICKET_KIND, listMinor: Math.max(0, l.amountMinor), quantity: 1, reduced: reduced.has(l.ticketTypeId),
    facts: { productionId: performance.productionId, performanceId, bandId: l.bandId, ticketTypeId: l.ticketTypeId },
  }))
}

/** What comes off each line of a sale priced elsewhere (the till pricing all its panels together). */
export function pricedTickets(lines: readonly unknown[], priced: PricedSale, passCount = 0): PricedTickets {
  const byKey = new Map(priced.items.map(i => [i.key, i.discountMinor]))
  return { discounts: lines.map((_, i) => byKey.get(String(i)) ?? 0), passDiscounts: Array.from({ length: passCount }, (_, i) => byKey.get(`pass:${i}`) ?? 0), priced }
}

/**
 * Writes the savings after the seats' claims and the passes' sale lines; the reference each ticket
 * line and each pass line keeps, in their orders. A ticket's saving stands on its claim, a pass's on its line.
 */
export async function redeemTickets(unit: UnitView, priced: PricedTickets, sale: { orderId: string, claimIds: readonly (string | undefined)[], passLineIds?: readonly string[] }): Promise<{ tickets: (string | null)[], passes: (string | null)[] }> {
  const { orderId, claimIds, passLineIds = [] } = sale
  const refs: Record<string, string> = {}
  priced.discounts.forEach((d, i) => {
    if (d > 0 && claimIds[i]) refs[String(i)] = claimIds[i]!
  })
  priced.passDiscounts.forEach((d, i) => {
    if (d > 0 && passLineIds[i]) refs[`pass:${i}`] = passLineIds[i]!
  })
  const kept = await redeemSale(unit, priced.priced, { kind: TICKET_KIND, saleRef: orderId, refs })
  return { tickets: priced.discounts.map((_, i) => kept[String(i)] ?? null), passes: priced.passDiscounts.map((_, i) => kept[`pass:${i}`] ?? null) }
}

/** No saving on any line: for a sale priced without a code where nothing applies. */
export const unpriced = (count: number, passes = 0): PricedTickets => ({ discounts: Array.from({ length: count }, () => 0), passDiscounts: Array.from({ length: passes }, () => 0), priced: { items: [], applied: [], savings: [], stale: [] } })

/** What the promotions kept on lines were, for the basket's summary. */
/**
 * Moves the promotions' uses on tickets to the seats they were taken again on (a split booking):
 * each line's kept saving, by old redemption id, becomes a new one on the new claim and order.
 */
export async function moveTicketSavings(unit: UnitView, orderId: string, lines: readonly { redemptionId: string | null, claimId: string }[]): Promise<Map<string, string>> {
  const moves = lines.flatMap(l => l.redemptionId ? [{ id: l.redemptionId, ref: l.claimId, saleRef: orderId }] : [])
  return new Map(Object.entries(await moveSavings(unit, moves)))
}

/** Gives back the uses of ticket savings that no longer come off (a ticket retyped at its new list price). */
export async function releaseTicketSavings(unit: UnitView, orderId: string, redemptionIds: readonly string[]): Promise<void> {
  if (redemptionIds.length) await redeemSale(unit, { items: [], applied: [], savings: [], stale: [...redemptionIds] }, { kind: TICKET_KIND, saleRef: orderId, refs: {} })
}

export { describeSavings }
