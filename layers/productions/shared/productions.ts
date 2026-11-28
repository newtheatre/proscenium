// What both sides of Productions agree on: field limits and the department vocabulary's id.
export const LIMITS = {
  positionName: 60,
  creditRole: 120,
  character: 120,
  requirements: 5,
} as const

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

export interface TeamPage {
  production: { id: string, title: string, slug: string }
  current: TeamRow[]
  left: TeamRow[]
  positions: PositionRow[]
  canManage: boolean
  offerCredits: boolean
  noLead: boolean
}
