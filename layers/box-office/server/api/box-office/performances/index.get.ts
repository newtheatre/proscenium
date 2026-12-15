// Performances for box office staff (Box office specification, part 6, "Performances"): those still
// to come, soonest first, each with its production, its sale state and how many of its seats are taken, so a
// manager sees at a glance what is not yet on sale and what is selling.
import { all, defineRoute, nowMs } from '#kit'
import { listPerformances, productionNames } from '#modules/core'

const MOST = 200 // not-policy: how many performances the page lists at once
const DAY = 86_400_000 // not-policy: performances that started earlier today stay listed, for latecomers and the door

export default defineRoute({ ability: 'box-office.performance.manage', rateLimit: 'default' }, async () => {
  const coming = (await listPerformances({ from: nowMs() - DAY })).filter(p => p.state !== 'cancelled').slice(0, MOST)
  if (!coming.length) return { performances: [] }
  const ids = JSON.stringify(coming.map(p => p.id))
  const sales = new Map((await all<{ performance_id: string, state: string }>('SELECT performance_id, state FROM box_office_performance_sales WHERE performance_id IN (SELECT value FROM json_each(?))', ids)).map(s => [s.performance_id, s.state]))
  const seats = new Map((await all<{ performance_id: string, capacity: number, claimed: number }>(
    'SELECT performance_id, sum(capacity) AS capacity, sum(claimed) AS claimed FROM box_office_pools WHERE performance_id IN (SELECT value FROM json_each(?)) GROUP BY performance_id', ids)).map(s => [s.performance_id, s]))
  const titles = await productionNames(coming.map(p => p.productionId))
  return {
    performances: coming.map(p => ({
      id: p.id,
      productionId: p.productionId,
      title: titles.get(p.productionId)!.title,
      label: p.label,
      startsAt: p.startsAt,
      scheduled: p.state === 'scheduled',
      sales: sales.get(p.id) ?? null,
      capacity: seats.get(p.id)?.capacity ?? 0,
      taken: seats.get(p.id)?.claimed ?? 0,
    })),
  }
})
