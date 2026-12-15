// What Choose tickets says the tickets will come to, worked out as the server will: each saving
// takes the dearest tickets it is for first, up to its limit for one order.

/** One ticket: its list price, and what a code or an automatic offer (`by`) brings it to, at most `most` an order. */
export interface PricedTicket { full: number, with?: number, by?: string, most?: number | null }

export function estimatedTotal(tickets: readonly PricedTicket[]): number {
  const groups = new Map<string, PricedTicket[]>()
  for (const t of tickets) if (t.with !== undefined && t.by) groups.set(t.by, [...groups.get(t.by) ?? [], t])
  let saving = 0
  for (const group of groups.values()) {
    const taken = [...group].sort((a, b) => b.full - a.full).slice(0, group[0]!.most ?? Infinity)
    saving += taken.reduce((sum, t) => sum + t.full - t.with!, 0)
  }
  return tickets.reduce((sum, t) => sum + t.full, 0) - saving
}
