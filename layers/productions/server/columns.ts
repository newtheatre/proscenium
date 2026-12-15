// PD-34: the three columns Productions adds to the console's productions list, read set-wise once for
// the page and filtered by what the person may see on each production.
import { all, can, today } from '#kit'
import type { Actor } from '#kit'
import type { ListColumnsRow } from '../shared/productions'
import { isSecured } from '../shared/rights'

interface TaskSums { productionId: string, overdue: number, nextTitle: string | null, nextOn: string | null }

export async function listColumns(actor: Actor): Promise<Record<string, ListColumnsRow>> {
  const on = await today()
  const [productions, licences, tasks] = await Promise.all([
    all<{ id: string, kind: string }>('SELECT id, kind FROM core_productions WHERE state <> \'cancelled\''),
    all<{ productionId: string, state: string }>('SELECT production_id AS productionId, state FROM productions_licences WHERE state <> \'withdrawn\''),
    all<TaskSums>(`SELECT t.production_id AS productionId,
        sum(t.kind = 'task' AND t.due_on < ?1) AS overdue,
        (SELECT m.title FROM productions_tasks m WHERE m.production_id = t.production_id AND m.kind = 'milestone' AND m.state = 'open' AND m.due_on >= ?1 ORDER BY m.due_on, m.sort LIMIT 1) AS nextTitle,
        (SELECT min(m.due_on) FROM productions_tasks m WHERE m.production_id = t.production_id AND m.kind = 'milestone' AND m.state = 'open' AND m.due_on >= ?1) AS nextOn
      FROM productions_tasks t WHERE t.state = 'open' GROUP BY t.production_id`, on),
  ])
  const states = new Map<string, string[]>()
  for (const l of licences) states.set(l.productionId, [...states.get(l.productionId) ?? [], l.state])
  const byTasks = new Map(tasks.map(t => [t.productionId, t]))
  const out: Record<string, ListColumnsRow> = {}
  for (const p of productions) out[p.id] = await cellsFor(actor, p, { states: states.get(p.id) ?? [], tasks: byTasks.get(p.id) })
  return out
}

async function cellsFor(actor: Actor, p: { id: string, kind: string }, read: { states: string[], tasks?: TaskSums }): Promise<ListColumnsRow> {
  const [rights, taskView] = await Promise.all([can(actor, 'productions.licence.view', ['core.production', p.id]), can(actor, 'productions.task.view', ['core.production', p.id])])
  const row: ListColumnsRow = {}
  if (rights.allowed && p.kind === 'own') row.rights = !read.states.length ? 'none' : isSecured(read.states) ? 'secured' : 'open'
  if (taskView.allowed) {
    row.overdue = read.tasks?.overdue ?? 0
    row.nextMilestone = read.tasks?.nextOn ? { title: read.tasks.nextTitle ?? '', dueOn: read.tasks.nextOn } : null
  }
  return row
}
