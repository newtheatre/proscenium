// PD-35: the engaged production's tasks and submitted show reports, for the company's contacts and for
// staff. Companies checks the viewer before this is read; a production with neither shows no panel.
import { all, first, today } from '#kit'
import type { EngagementReport, EngagementTask, EngagementWork } from '../../../shared/engagement'

interface Engagement { productionId: string | null }

const TASKS = 'FROM productions_tasks WHERE production_id = ? AND state <> \'not-needed\''
const REPORTS = 'FROM productions_show_reports r JOIN core_performances f ON f.id = r.performance_id WHERE r.production_id = ? AND r.state = \'submitted\''

export default {
  label: 'productions.engagement.title',
  component: 'ProductionsEngagementWork',
  order: 20, // not-policy: its place among an engagement's panels
  appliesTo: async (e: Engagement) => !!e.productionId
    && !!(await first(`SELECT 1 ${TASKS} UNION ALL SELECT 1 ${REPORTS} LIMIT 1`, e.productionId, e.productionId)),
  async read(e: Engagement): Promise<EngagementWork | null> {
    if (!e.productionId) return null
    const on = await today()
    const [tasks, reports] = await Promise.all([
      all<Omit<EngagementTask, 'overdue'>>(`SELECT id, kind, title, due_on AS dueOn, state ${TASKS} ORDER BY due_on IS NULL, due_on, sort, id`, e.productionId),
      all<EngagementReport>(`SELECT r.performance_id AS performanceId, f.starts_at AS startsAt, f.label, r.submitted_at AS submittedAt, r.summary ${REPORTS} ORDER BY f.starts_at`, e.productionId),
    ])
    return { tasks: tasks.map(t => ({ ...t, overdue: t.state === 'open' && !!t.dueOn && t.dueOn < on })), reports }
  },
}
