// Whether a ticket needs its kind named wherever a booking is shown. Choose tickets leaves the name
// out where there is only one kind the public can book ("Tickets, £12"), so the basket, the booking
// pages and the messages do too: "2 tickets" rather than "2 × Full price" for a free show.
import { all } from '#kit'
import { sellableTypes } from './ticket-types'
import { pricesForMany, type Price } from './prices'
import { typesInSeveralSections } from '../shared/sections'

/** The kinds of ticket that go unnamed at a performance, as `${bandId} ${ticketTypeId}`. */
export async function unnamedKinds(performanceId: string): Promise<Set<string>> {
  return (await unnamedKindsOf([performanceId])).get(performanceId) ?? new Set()
}

/** unnamedKinds for many performances in a few reads, whatever their number. */
async function unnamedKindsOf(performanceIds: readonly string[]): Promise<Map<string, Set<string>>> {
  const ids = [...new Set(performanceIds)]
  // The bands Choose tickets offers (availability.ts): a pool on sale, but not an empty wheelchair pool.
  const [pools, prices, types] = await Promise.all([
    all<{ performance_id: string, band_id: string }>(`SELECT o.performance_id, o.band_id FROM box_office_pools o JOIN box_office_bands b ON b.id = o.band_id
      JOIN box_office_performance_sales s ON s.performance_id = o.performance_id
      WHERE o.performance_id IN (SELECT value FROM json_each(?)) AND NOT (b.kind = 'wheelchair' AND o.capacity = 0)`, JSON.stringify(ids)),
    pricesForMany(ids),
    sellableTypes(),
  ])
  return new Map(ids.map(id => [id, unnamedAt(pools.filter(p => p.performance_id === id).map(p => p.band_id), prices.get(id) ?? [], types)]))
}

function unnamedAt(bandIds: string[], prices: Price[], types: Awaited<ReturnType<typeof sellableTypes>>): Set<string> {
  const bands = bandIds.map(bandId => ({
    bandId,
    // What anyone could book online, then what they may book without qualifying for it.
    offered: prices.filter(p => p.bandId === bandId).map(p => types.get(p.ticketTypeId)).filter(type => !!type && type.kind !== 'complimentary' && type.channel !== 'desk'),
  })).filter(b => b.offered.length)
  if (bands.length !== 1) return new Set()
  const open = bands[0]!.offered.filter(type => !type!.requirementRefs.length)
  return open.length === 1 ? new Set([`${bands[0]!.bandId} ${open[0]!.id}`]) : new Set()
}

/** Which of a booking's lines go unnamed, as `${performance_id} ${band_id} ${ticket_type_id}`. */
export async function unnamedLines(lines: readonly { performance_id: string, band_id: string, ticket_type_id: string }[]): Promise<Set<string>> {
  const out = new Set<string>()
  if (!lines.length) return out
  for (const [performanceId, kinds] of await unnamedKindsOf(lines.map(l => l.performance_id))) {
    for (const kind of kinds) out.add(`${performanceId} ${kind}`)
  }
  return out
}

export const lineKey = (l: { performance_id: string, band_id: string, ticket_type_id: string }) => `${l.performance_id} ${l.band_id} ${l.ticket_type_id}`

/** The lines with `band_name` kept only where their type is sold in more than one section of the performance. */
export async function withSections<T extends { performance_id: string, ticket_type_id: string, band_name: string | null }>(lines: readonly T[]): Promise<T[]> {
  const named = lines.filter(l => l.band_name).map(l => l.performance_id)
  const prices = named.length ? await pricesForMany(named) : new Map<string, Price[]>()
  const several = new Map([...prices].map(([performanceId, rows]) => [performanceId, typesInSeveralSections(rows)]))
  return lines.map(l => l.band_name && !several.get(l.performance_id)?.has(l.ticket_type_id) ? { ...l, band_name: null } : l)
}
