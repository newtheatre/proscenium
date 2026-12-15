// PD-34: the counts behind Productions' home cards, each for the productions the person may read.
import { all, can, today } from '#kit'
import type { Actor } from '#kit'
import { outstandingReports, tonightsReports } from './show-reports'

export interface OverdueProduction { productionId: string, title: string, count: number }

/** Each production with open tasks past their due date that the person may see the tasks of, the most behind first. */
export async function overdueByProduction(actor: Actor): Promise<OverdueProduction[]> {
  const rows = await all<OverdueProduction>(`SELECT t.production_id AS productionId, p.title, count(*) AS count FROM productions_tasks t JOIN core_productions p ON p.id = t.production_id
    WHERE t.state = 'open' AND t.due_on < ? AND p.state NOT IN ('withdrawn', 'cancelled') GROUP BY t.production_id ORDER BY count DESC, p.title COLLATE NOCASE`, await today())
  const out: OverdueProduction[] = []
  for (const r of rows) if ((await can(actor, 'productions.task.view', ['core.production', r.productionId])).allowed) out.push(r)
  return out
}

/** Open tasks past their due date on productions the person may see the tasks of. */
export const overdueTasks = async (actor: Actor) => (await overdueByProduction(actor)).reduce((n, r) => n + r.count, 0)

export const reportsOutstanding = async (actor: Actor) => (await outstandingReports(actor)).length

export const tonightToWrite = async (actor: Actor) => (await tonightsReports(actor)).filter(r => r.state !== 'submitted' && !r.cancelled).length
