// The words a plan and an entry move through (spec part 3), shared by the server and the screens.
export const PLAN_STATES = ['planning', 'published', 'closed'] as const
export const ENTRY_SOURCES = ['call', 'manual', 'companies', 'import'] as const
export const ENTRY_KINDS = ['own', 'visiting', 'hire', 'event'] as const
export const ENTRY_STATES = ['candidate', 'accepted', 'declined', 'withdrawn'] as const
export const ENTRY_SHAPES = ['timed', 'drop-in'] as const
export const RIGHTS = ['none-needed', 'needed', 'held-by-company', 'unknown'] as const
export const WITHDRAWN_REASONS = ['applicant', 'staff', 'production-cancelled', 'retention'] as const
export const WINDOW_KINDS = ['can', 'cannot', 'prefer'] as const
export const NEED_LEVELS = ['required', 'preferred'] as const
/** A contact is told about the entry's slots; a member only counts for "in two places" (W7). */
export const PERSON_ROLES = ['contact', 'member'] as const
export type PersonRole = typeof PERSON_ROLES[number]
/** W8: what an entry may need and a space may offer. */
export const TECH_NEED = 'programme-planning.tech-need'
export const SLOT_CHOICES = 10 // not-policy: the bound on a choice's rank
/** The vocabulary's first terms, which the call templates also offer by name. */
export const NEEDS_OFFERED = ['Blackout', 'Piano', 'Projector', 'Sprung floor', 'Haze allowed', 'Live band', 'Fly bars', 'Wheelchair access to the stage']
export const NOTICE_KINDS = ['slots', 'changed', 'cancelled'] as const
export type NoticeKind = typeof NOTICE_KINDS[number]

export type PlanState = typeof PLAN_STATES[number]
export type EntryKind = typeof ENTRY_KINDS[number]
export type EntryShape = typeof ENTRY_SHAPES[number]
export type EntryState = typeof ENTRY_STATES[number]

// The entry columns' bounds (part 2), checked by the routes before the table's own checks.
export const ENTRY_LIMITS = { title: 200, minutes: 1440, getInOut: 720, wanted: 60, note: 2000 } // not-policy: the columns' bounds

/** Where a season's call is (screen 2): its phase for everyone, and when it opens and closes. */
export interface CallStatus { phase: 'open' | 'not-yet' | 'paused' | 'closed', opensAt: number | null, closesAt: number | null }

type Tone = 'neutral' | 'info' | 'warning' | 'success'
const STAGE_TONES: Record<string, Tone> = { in_review: 'info', returned: 'warning', approved: 'success' }
/** A call stage's badge tone by its kind: amber while the proposal is back with its proposer (PP-36). */
export const stageTone = (kind: string | null | undefined): Tone => STAGE_TONES[kind ?? ''] ?? 'neutral'

/** PP-38: a season's proposals to decide, and when its call closes while it is open. */
export interface ToDecide { seasonSlug: string, seasonName: string, count: number, closesAt: number | null }
