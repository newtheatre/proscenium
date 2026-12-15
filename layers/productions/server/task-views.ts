// What the Tasks tab draws (S2, S16): the tasks, and what a lead needs to add and apply them.
import { all, can, first, today } from '#kit'
import type { Actor } from '#kit'
import { previousDate } from '#kit/clock'
import { listTerms } from '#modules/core'
import { DEPARTMENT_VOCABULARY, type TaskPage } from '../shared/productions'
import { DUPLICATE, tasksOf } from './tasks'
import { teamOf } from './team'

/**
 * PD-47: each live template, with the titles of its items that this production already has as tasks made
 * from another template, which applying it would otherwise make twice.
 */
async function templatesFor(productionId: string): Promise<TaskPage['templates']> {
  const rows = await all<{ id: string, name: string, duplicates: string }>(`SELECT t.id, t.name, (SELECT json_group_array(i.title) FROM productions_template_items i
      WHERE i.template_id = t.id AND ${DUPLICATE('i', 't.id', '?1')}) AS duplicates
    FROM productions_templates t WHERE t.archived_at IS NULL ORDER BY t.name COLLATE NOCASE`, productionId)
  return rows.map(r => ({ id: r.id, name: r.name, duplicates: JSON.parse(r.duplicates) as string[] }))
}

export async function taskPage(actor: Actor, productionId: string): Promise<TaskPage> {
  const canManage = !!(await can(actor, 'productions.task.manage', ['core.production', productionId])).allowed
  const [tasks, team, templates, positions, dated, departments, on] = await Promise.all([
    tasksOf(actor, productionId),
    canManage ? teamOf(productionId) : [],
    canManage ? templatesFor(productionId) : [],
    canManage ? all<{ id: string, name: string }>('SELECT id, name FROM productions_positions WHERE archived_at IS NULL ORDER BY sort, name COLLATE NOCASE') : [],
    first('SELECT 1 FROM core_performances WHERE production_id = ? AND state IN (\'scheduled\', \'completed\')', productionId),
    listTerms(DEPARTMENT_VOCABULARY, { group: 'production' }),
    today(),
  ])
  const people = new Map(team.map(m => [m.accountId, m.name]))
  return {
    tasks,
    canManage,
    templates,
    positions,
    team: [...people].map(([accountId, name]) => ({ accountId, name })),
    departments: departments.map(d => ({ id: d.id, name: d.label })),
    datedByPerformances: !!dated,
    today: on,
    weekEnds: previousDate(on, -7), // not-policy: the Due filter's "this week" is the next seven days
  }
}
