// What the Tasks tab draws (S2, S16): the tasks, and what a lead needs to add and apply them.
import { all, can, first, today } from '#kit'
import type { Actor } from '#kit'
import { previousDate } from '#kit/clock'
import { listTerms } from '#modules/core'
import { DEPARTMENT_VOCABULARY, type TaskPage } from '../shared/productions'
import { tasksOf } from './tasks'
import { teamOf } from './team'

export async function taskPage(actor: Actor, productionId: string): Promise<TaskPage> {
  const canManage = !!(await can(actor, 'productions.task.manage', ['core.production', productionId])).allowed
  const [tasks, team, templates, positions, dated, departments, on] = await Promise.all([
    tasksOf(actor, productionId),
    canManage ? teamOf(productionId) : [],
    canManage ? all<{ id: string, name: string }>('SELECT id, name FROM productions_templates WHERE archived_at IS NULL ORDER BY name COLLATE NOCASE') : [],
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
