// What both sides of Productions agree on: field limits and the department vocabulary's id.
export const LIMITS = {
  positionName: 60,
  creditRole: 120,
  character: 120,
  requirements: 5,
  templateName: 80,
  templateDescription: 500,
  itemTitle: 120,
  itemDetail: 1000,
  taskDetail: 2000,
  reason: 200,
  offsetDays: 365,
} as const

export const PRODUCTION_KINDS = ['own', 'visiting', 'hire', 'event'] as const
export const ANCHORS = ['created', 'first-performance', 'last-performance'] as const
export const TASK_KINDS = ['task', 'milestone'] as const
export const TASK_STATES = ['open', 'done', 'not-needed'] as const

export const DEPARTMENT_VOCABULARY = 'core.department'

export interface PositionRow {
  id: string
  name: string
  departmentTermId: string
  departmentSlug: string
  departmentLabel: string
  lead: boolean
  creditRole: string | null
  creditSectionTermId: string | null
  perCharacter: boolean
  requirements: string[]
  sort: number
  archived: boolean
}

export interface TeamRow {
  teamMemberId: string
  accountId: string
  name: string
  positionId: string
  positionName: string
  departmentTermId: string
  departmentSlug: string
  departmentLabel: string
  lead: boolean
  characterName: string | null
  joinedOn: string
  leftOn: string | null
  creditId: string | null
  creditVisibility: 'public' | 'members' | 'hidden' | null
}

/** PD-34: one production's cells in the console list; a field is absent when the person may not see it. */
export interface ListColumnsRow { rights?: 'secured' | 'open' | 'none', overdue?: number, nextMilestone?: { title: string, dueOn: string } | null }

/** PD-42: one requirement a person does not meet for a position, in the source's words. */
export interface TrainingGap { ref: string, label: string, reason: string | null, remedy: { label: string, to: string } | null }

/** PD-07: someone credited on the production who holds no team position, with the position their role words match. */
export interface CreditedRow { creditId: string, accountId: string, name: string, role: string, positionId: string | null }

/** PD-08: the team's contact sheet as drawn now; my own switch, and whether the theatre shows one at all. */
export interface ContactSheet { enabled: boolean, onTeam: boolean, sharing: boolean, contacts: { accountId: string, name: string, positions: string[], email: string | null, phone: string | null }[], underEighteen: string[] }

export interface TeamPage {
  production: { id: string, title: string, slug: string }
  current: TeamRow[]
  left: TeamRow[]
  positions: PositionRow[]
  canManage: boolean
  offerCredits: boolean
  noLead: boolean
  credited: CreditedRow[]
  /** PD-42: for leads, what each current member's position needs that they lack, by team member id. */
  training: Record<string, TrainingGap[]>
  /** PD-46: for leads, the accounts under 18 today; empty for anyone else. */
  underEighteen: string[]
}

export interface MyProduction { id: string, slug: string, title: string, firstStartsAt: number | null, lastEndsAt: number | null, over: boolean, positions: string[] }

export interface Workspace {
  production: { id: string, slug: string, title: string, moved: boolean }
  team: TeamRow[]
  canSchedule: boolean
  canRights: boolean
  canReports: boolean
  /** A lead: the Team tab adds, changes and sees people leave in place. */
  canManage: boolean
  /** PD-46: for leads, the accounts under 18 today; empty for anyone else. */
  underEighteen: string[]
  tabs: { id: string, labelKey: string, component: string, order: number }[]
}

export interface ScheduleEntry {
  source: string
  at: number
  endsAt?: number
  title: string
  kind: string
  to?: string
  /** PD-46, for leads: who on the team is under 18 on a performance ending after core's latest finish. */
  underEighteen?: string[]
}
export interface ScheduleUnavailable { source: string, label: string }

export interface TemplateItemRow {
  id: string
  kind: typeof TASK_KINDS[number]
  title: string
  detail: string | null
  departmentTermId: string | null
  ownerPositionId: string | null
  anchor: typeof ANCHORS[number]
  offsetDays: number
  closesWhen: string | null
  ruleAvailable: boolean
  sort: number
}

export interface TemplateRow { id: string, name: string, description: string | null, defaultForKind: typeof PRODUCTION_KINDS[number] | null, archived: boolean, items: number }
export interface TemplateDetail extends TemplateRow { itemList: TemplateItemRow[] }

export interface TaskRow {
  id: string
  kind: typeof TASK_KINDS[number]
  title: string
  detail: string | null
  departmentTermId: string | null
  ownerPositionId: string | null
  ownerPositionName: string | null
  ownerAccountId: string | null
  ownerName: string | null
  dueOn: string | null
  duePinned: boolean
  state: typeof TASK_STATES[number]
  closesWhen: string | null
  closedByRule: boolean
  ruleAvailable: boolean
  doneAt: number | null
  notNeededReason: string | null
  mine: boolean
  canWork: boolean
}

export interface TaskPage {
  tasks: TaskRow[]
  canManage: boolean
  /** Live templates; `duplicates` are its items' titles this production already has from another template (PD-47). */
  templates: { id: string, name: string, duplicates: string[] }[]
  positions: { id: string, name: string }[]
  team: { accountId: string, name: string }[]
  departments: { id: string, name: string }[]
  datedByPerformances: boolean
  today: string
  /** The last day the Due filter's "this week" reaches. */
  weekEnds: string
}
