// PD-34: the counts behind Productions' home cards, each for the productions the person may read.
import { all, can, today } from '#kit'
import type { Actor } from '#kit'
import { outstandingReports, tonightsReports } from './show-reports'

/** Open tasks past their due date on productions the person may see the tasks of. */
export async function overdueTasks(actor: Actor): Promise<number> {
  const rows = await all<{ productionId: string, n: number }>(`SELECT t.production_id AS productionId, count(*) AS n FROM productions_tasks t JOIN core_productions p ON p.id = t.production_id
    WHERE t.state = 'open' AND t.due_on < ? AND p.state NOT IN ('withdrawn', 'cancelled') GROUP BY t.production_id`, await today())
  let total = 0
  for (const r of rows) if ((await can(actor, 'productions.task.view', ['core.production', r.productionId])).allowed) total += r.n
  return total
}

export const reportsOutstanding = async (actor: Actor) => (await outstandingReports(actor)).length

export const tonightToWrite = async (actor: Actor) => (await tonightsReports(actor)).filter(r => r.state !== 'submitted' && !r.cancelled).length
