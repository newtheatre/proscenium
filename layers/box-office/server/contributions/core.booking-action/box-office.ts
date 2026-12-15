// Box office's answer for the booking button on the public pages (Box office specification, part 5,
// "The booking action in the core's states"). One call answers every date on a page, in three
// reads whatever their number. A date with no sales record, or a draft with no opening time, is left
// out, so the core falls back to the external link. How full a date is comes only as far as the
// theatre's availability.seats-left allows (seats-left.ts), never the house's size.
import { all, nowMs, requirements, useSetting } from '#kit'
import type { BookingAction, BookingAnswer, PriceSummary } from '#modules/core'
import { pricesForMany, WHEELCHAIR_TYPE } from '../../prices'
import { sellableTypes, soldOn } from '../../ticket-types'
import { seatsLeftRule, seatsLeftSay } from '../../seats-left'
import { waitingListLink } from '../../waiting-list'

/** Choose tickets and Check and pay, in a drawer over the show's page (BoxOfficeBookingDrawer.global.vue). */
const DRAWER = 'BoxOfficeBookingDrawer'

interface Sale { performance_id: string, state: string, on_sale_at: number | null, off_sale_at: number | null }

async function actions(subjects: Parameters<BookingAction['actions']>[0]): Promise<Record<string, BookingAnswer>> {
  if (!subjects.length) return {}
  const ids = JSON.stringify(subjects.map(s => s.id))
  const productionIds = JSON.stringify([...new Set(subjects.map(s => s.productionId))])
  const at = nowMs()
  const [sales, free, slugs] = await Promise.all([
    all<Sale>('SELECT performance_id, state, on_sale_at, off_sale_at FROM box_office_performance_sales WHERE performance_id IN (SELECT value FROM json_each(?))', ids),
    // Free seats as a buyer would find them: a lapsed hold nobody has swept is free (see availability.ts).
    // Wheelchair spaces are not seats, and are offered beside them.
    all<{ performance_id: string, free: number, capacity: number }>(
      `SELECT o.performance_id, sum(o.capacity) AS capacity, sum(max(0, o.capacity - o.claimed + (SELECT count(*) FROM box_office_claims c JOIN box_office_holds h ON h.id = c.hold_id
          WHERE c.pool_id = o.id AND c.state = 'held' AND c.expires_at IS NOT NULL AND c.expires_at <= ?1 AND h.kind <> 'payment'))) AS free
        FROM box_office_pools o WHERE o.performance_id IN (SELECT value FROM json_each(?2))
          AND o.band_id NOT IN (SELECT id FROM box_office_bands WHERE kind = 'wheelchair') GROUP BY o.performance_id`, at, ids),
    all<{ id: string, slug: string }>('SELECT id, slug FROM core_productions WHERE id IN (SELECT value FROM json_each(?))', productionIds),
  ])
  const saleOf = new Map(sales.map(s => [s.performance_id, s]))
  const freeOf = new Map(free.map(f => [f.performance_id, f]))
  const slugOf = new Map(slugs.map(p => [p.id, p.slug]))
  const rule = await seatsLeftRule()
  const closeBefore = (await useSetting('box-office.sales.close-before') as number) * 1000 // not-policy: seconds to milliseconds

  const out: Record<string, BookingAnswer> = {}
  for (const subject of subjects) {
    const sale = saleOf.get(subject.id)
    const slug = slugOf.get(subject.productionId)
    if (!sale || !slug) continue
    const link = `/book/${slug}/${subject.id}`
    const over = at >= (sale.off_sale_at ?? subject.startsAt - closeBefore)
    if (sale.state === 'draft' || (sale.state === 'on_sale' && sale.on_sale_at !== null && at < sale.on_sale_at)) {
      if (sale.on_sale_at !== null && !over) out[subject.id] = { state: 'not-yet', opensAt: sale.on_sale_at }
      continue
    }
    if (sale.state !== 'on_sale' || over) {
      out[subject.id] = { state: 'closed' }
      continue
    }
    const house = freeOf.get(subject.id)
    const say = seatsLeftSay(rule, house?.free ?? 0, house?.capacity ?? 0)
    out[subject.id] = say.state === 'sold-out' ? await soldOut(subject.id, slug, at) : { ...say, link, drawer: DRAWER }
  }
  return out
}

/** BO-06: sold out, with the way onto the waiting list while it takes places. */
async function soldOut(performanceId: string, slug: string, at: number): Promise<BookingAnswer> {
  const waitingList = await waitingListLink(performanceId, slug, at)
  return waitingList ? { state: 'sold-out', waitingList } : { state: 'sold-out' }
}

/** Dates looked at for each production's price: enough to find its range without reading every one. */
const DATES_PER_PRODUCTION = 10 // not-policy: a bound on one read, not a rule of the theatre

/**
 * What each production is sold at, from its dates to come that are or will be on sale. "From" is
 * the lowest price open to anyone, with no proof or membership asked; each type that needs something (a membership, a concession)
 * and comes in lower is given by its own name. Free tickets and tickets that ride on a paid one are
 * not prices anyone books at, and a type sold only at the desk is not on offer to a reader of the
 * listing, so they are left out.
 */
async function prices(productionIds: string[]): Promise<Record<string, PriceSummary>> {
  if (!productionIds.length) return {}
  const at = nowMs()
  const [dates, types] = await Promise.all([
    all<{ id: string, production_id: string }>(
      `SELECT id, production_id FROM (SELECT f.id, f.production_id, row_number() OVER (PARTITION BY f.production_id ORDER BY f.starts_at) AS n
          FROM core_performances f JOIN box_office_performance_sales s ON s.performance_id = f.id
          WHERE f.production_id IN (SELECT value FROM json_each(?1)) AND f.state = 'scheduled' AND f.starts_at > ?2 AND s.state <> 'closed')
        WHERE n <= ?3 -- not-policy: numbered parameters`,
      JSON.stringify(productionIds), at, DATES_PER_PRODUCTION),
    sellableTypes(),
  ])
  const many = await pricesForMany(dates.map(d => d.id), at)
  const priced = dates.map(d => ({ productionId: d.production_id, prices: many.get(d.id) ?? [] }))

  const lowest = new Map<string, { currency: string, byType: Map<string, number> }>()
  for (const { productionId, prices: rows } of priced) {
    for (const price of rows) {
      const type = types.get(price.ticketTypeId)
      // A wheelchair space is priced as the seats beside it and is booked as access, not a price of its own.
      if (!type || type.kind === 'complimentary' || type.kind === 'companion' || type.managedBy === WHEELCHAIR_TYPE || type.needsPaidTicket || !soldOn(type.channel, 'online')) continue
      const entry = lowest.get(productionId) ?? { currency: price.currency, byType: new Map<string, number>() }
      if (entry.currency !== price.currency) continue
      const was = entry.byType.get(type.id)
      if (was === undefined || price.amountMinor < was) entry.byType.set(type.id, price.amountMinor)
      lowest.set(productionId, entry)
    }
  }

  // A concession, or any type that asks for proof or a membership, is not a price a passer-by can
  // book at: it is named on its own rather than read as "From" (a student's price is not everyone's).
  const qualifies = (id: string) => {
    const type = types.get(id)!
    return type.requirementRefs.length > 0 || type.kind === 'concession' || !!type.proofNote
  }
  // A price held by an account (a membership, an award) is gated, never quoted to everyone, unless
  // its source says anyone may take it up themselves, such as a membership the site lets people join.
  const held = [...types.values()].filter(type => type.requirementRefs.length)
  const described = held.length ? await requirements.describe([...new Set(held.flatMap(type => type.requirementRefs))]) : {}
  const gated = (id: string) => {
    const refs = types.get(id)!.requirementRefs
    return refs.length > 0 && !refs.some(ref => described[ref]?.open)
  }
  const out: Record<string, PriceSummary> = {}
  for (const [productionId, { currency, byType }] of lowest) {
    const open = [...byType].filter(([id]) => !qualifies(id)).map(([, amount]) => amount)
    const fromMinor = open.length ? Math.min(...open) : null
    const toMinor = open.length ? Math.max(...open) : null
    const others = [...byType]
      .filter(([id, amount]) => qualifies(id) && (fromMinor === null || amount < fromMinor))
      .map(([id, amountMinor]) => ({ label: types.get(id)!.name, amountMinor, ...(gated(id) ? { gated: true as const } : {}) }))
      .sort((a, b) => a.amountMinor - b.amountMinor || a.label.localeCompare(b.label))
    out[productionId] = { currency, fromMinor, toMinor, others }
  }
  return out
}

export default { actions, prices } satisfies BookingAction
