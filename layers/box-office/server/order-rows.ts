// The orders list's rows (Box office specification, part 6, "Orders"): each order with its buyer,
// its first show and whether it was comped or booked on a pass, read for the whole page at once.
import { all } from '#kit'
import { accountLabels, performanceSummaries } from '#modules/core'
import { passesOf } from './orders'

interface Found { id: string, accountId: string | null }

export async function staffOrderRows<T extends Found>(found: readonly T[]) {
  const ids = JSON.stringify(found.map(o => o.id))
  // A pass sold on its own has no performance: its row shows no show.
  const lines = new Map((await all<{ order_id: string, performance_id: string, comp: number }>(`SELECT order_id, performance_id, comp FROM (
      SELECT order_id, performance_id, comp_request_id IS NOT NULL AS comp, row_number() OVER (PARTITION BY order_id ORDER BY id) AS n
      FROM box_office_order_lines WHERE order_id IN (SELECT value FROM json_each(?)) AND performance_id IS NOT NULL) WHERE n = 1`, ids)).map(l => [l.order_id, l]))
  const [performances, buyers, passes] = await Promise.all([
    performanceSummaries([...lines.values()].map(l => l.performance_id)),
    accountLabels(found.flatMap(o => o.accountId ? [o.accountId] : [])),
    passesOf(found.map(o => o.id)),
  ])
  return found.map((o) => {
    const line = lines.get(o.id)
    const performance = line ? performances.get(line.performance_id) : undefined
    return {
      ...o,
      buyer: o.accountId ? buyers[o.accountId] ?? null : null,
      show: performance?.productionTitle ?? null,
      startsAt: performance?.startsAt ?? null,
      // Issued free from a request for complimentary tickets: shown as such, not as paid.
      complimentary: !!line?.comp,
      // Booked on a pass: named, with whether the pass itself is paid for.
      pass: passes.get(o.id) ?? null,
    }
  })
}
