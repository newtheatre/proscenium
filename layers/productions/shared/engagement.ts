// PD-35: what a company's engagement shows of its production: the tasks still counted and the show reports submitted.
import type { TASK_KINDS, TASK_STATES } from './productions'

export interface EngagementTask { id: string, kind: typeof TASK_KINDS[number], title: string, dueOn: string | null, state: typeof TASK_STATES[number], overdue: boolean }
export interface EngagementReport { performanceId: string, startsAt: number, label: string | null, submittedAt: number, summary: string | null }
export interface EngagementWork { tasks: EngagementTask[], reports: EngagementReport[] }
