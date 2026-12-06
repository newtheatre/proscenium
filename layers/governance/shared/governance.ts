// What both sides of Governance agree on: field limits, the fixed lists and the shapes routes return.
export const DOCUMENT_LIMITS = { title: 120, summary: 500, changeNote: 500, reviewDays: 3650 } as const // not-policy: the data model's column limits
export const VISIBILITIES = ['staff', 'members', 'public'] as const
export const SIGN_OFF_KINDS = ['approved', 'reviewed-unchanged'] as const
export type Visibility = typeof VISIBILITIES[number]
export type SignOffKind = typeof SIGN_OFF_KINDS[number]
export const FEEDBACK_KINDS = ['bug', 'idea'] as const
export const FEEDBACK_SHELLS = ['console', 'live', 'members'] as const
export const FEEDBACK_STATES = ['new', 'acknowledged', 'forwarded', 'done', 'dismissed'] as const
export const UPSTREAM_STATES = ['not_sent', 'queued', 'sent', 'failed'] as const
export const FEEDBACK_LIMITS = { body: 4000, pagePath: 500, userAgent: 400, failures: 10, ref: 500, note: 1000 } as const // not-policy: the data model's column limits
export type FeedbackKind = typeof FEEDBACK_KINDS[number]
export type FeedbackShell = typeof FEEDBACK_SHELLS[number]
export type FeedbackState = typeof FEEDBACK_STATES[number]
/** F2: where a report may move to, from which states. Nothing returns to new. */
export const FEEDBACK_MOVES: Record<Exclude<FeedbackState, 'new'>, readonly FeedbackState[]> = {
  acknowledged: ['new'],
  forwarded: ['new'],
  done: ['new', 'acknowledged', 'forwarded'],
  dismissed: ['new', 'acknowledged', 'forwarded'],
}
export type DocumentState = 'draft' | 'current' | 'review-due' | 'lapsed' | 'retired'

export const LIMITS = {
  bodyName: 60,
  bodyDescription: 500,
  postKey: 40,
  postName: 80,
  postDescription: 1000,
  roleAddress: 254,
  seats: 20,
  termDays: 3650,
  requirements: 5,
  source: 120,
  displayName: 80,
  bio: 600,
} as const

export const TERM_RULES = ['year_end', 'days', 'open'] as const
export const CAPACITIES = ['elected', 'appointed', 'co-opted', 'acting'] as const
export const END_REASONS = ['resigned', 'removed', 'replaced', 'recorded-in-error', 'other'] as const
export const LISTING_DEFAULTS = ['ask', 'shown', 'hidden'] as const

export type TermRule = typeof TERM_RULES[number]
export type Capacity = typeof CAPACITIES[number]
export type EndReason = typeof END_REASONS[number]

export const POST_KEY = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/

export interface BodyRow {
  id: string
  name: string
  description: string | null
  listed: boolean
  sort: number
  archived: boolean
  quorum: number | null
  minutesPostId: string | null
}

export interface PostRow {
  id: string
  bodyId: string
  key: string
  name: string
  description: string | null
  roleAddress: string | null
  seats: number
  electable: boolean
  termRule: TermRule
  termDays: number | null
  requirements: string[]
  listed: boolean
  sort: number
  archived: boolean
}

/** One term as the console shows it: `lastDay` is the earlier of the planned end and an early end. */
export interface TermRow {
  id: string
  postId: string
  accountId: string
  name: string
  capacity: Capacity
  startsOn: string
  endsOn: string | null
  endedOn: string | null
  endReason: EndReason | null
  lastDay: string | null
  state: 'upcoming' | 'in-office' | 'ended'
  source: string | null
  showName: boolean
}

/** A holder on the public page: `name` is null until they agree to be named, and the post's name stands in. */
export interface PublicHolder { name: string | null, bio: string | null }
export interface PublicPost { key: string, name: string, description: string | null, roleAddress: string | null, holders: PublicHolder[], vacant: boolean }
export interface PublicBody { id: string, name: string, description: string | null, posts: PublicPost[], outOfDate: boolean }
export interface PublicCommittee { bodies: PublicBody[], lastChanged: string | null }

/** One of the signed-in person's own terms, on Your posts (GV-22). `answered`: they have chosen a listing. */
export interface MyTerm {
  id: string
  postName: string
  bodyName: string
  capacity: Capacity
  startsOn: string
  lastDay: string | null
  state: TermRow['state']
  showName: boolean
  displayName: string | null
  bio: string | null
  answered: boolean
}

// Handover (GV-12 to GV-14, H1 to H5): a pack per post per committee year.
export const HANDOVER_STATES = ['open', 'ready', 'received'] as const
export const HANDOVER_LIMITS = { item: 200, heading: 100, note: 20000, items: 100, notes: 50, attachments: 20 } as const // not-policy: the data model's column limits
export type HandoverState = typeof HANDOVER_STATES[number]

/** A contributed section's blocks: aggregates and links only, never a person's data. */
export type HandoverBlock
  = | { kind: 'text', text: string }
    | { kind: 'figures', rows: { label: string, value: number | string, unit?: string }[] }
    | { kind: 'links', rows: { label: string, href: string }[] }

// Meetings (GV-23, M1 to M8): a body's meeting from draft to approved minutes.
export const MEETING_KINDS = ['ordinary', 'annual', 'extraordinary'] as const
export const MEETING_STATES = ['draft', 'agenda_sent', 'held', 'minutes_approved', 'cancelled'] as const
export const STANDARD_ITEMS = ['apologies', 'last_minutes', 'matters_arising'] as const
export const ATTENDANCE = ['expected', 'apologies', 'present', 'absent'] as const
export const MEETING_LIMITS = { title: 200, place: 200, link: 500, reason: 500, notes: 4000, items: 50, quorum: 50 } as const // not-policy: the data model's column limits
export type MeetingKind = typeof MEETING_KINDS[number]
export type MeetingState = typeof MEETING_STATES[number]
export type StandardItem = typeof STANDARD_ITEMS[number]
export type AttendanceStatus = typeof ATTENDANCE[number]

export interface MeetingRow {
  id: string
  bodyId: string
  bodyName: string
  kind: MeetingKind
  title: string
  startsAt: number
  endsAt: number
  spaceId: string | null
  place: string | null
  onlineLink: string | null
  state: MeetingState
  lateNoticeReason: string | null
  quorumMet: boolean | null
  minutesDocumentId: string | null
  cancelReason: string | null
  agendaSentAt: number | null
  expected: number
  present: number
  /** Said by the server's clock, so a screen need not do time arithmetic. */
  started: boolean
  past: boolean
}

export interface MeetingItem {
  id: string
  position: number
  standard: StandardItem | null
  title: string
  presenterPostId: string | null
  presenterAccountId: string | null
  presenter: string | null
  notes: string | null
  reserved: boolean
}

export interface AttendanceRow { accountId: string, name: string, expected: boolean, status: AttendanceStatus, updatedAt: number }

export interface MeetingDetail {
  meeting: MeetingRow & { where: string | null, quorum: number | null }
  items: MeetingItem[]
  attendance: AttendanceRow[]
  /** Actions raised at this meeting, and the body's open actions for "Matters arising" (GV-23.2). */
  actions: ActionRow[]
  arising: ActionRow[]
  /** What the reader may do: manage is the body's meeting.manage; mine is their own attendance row. */
  access: { manage: boolean, member: boolean, mine: AttendanceStatus | null }
  /** For a manager's draft: whether sending the agenda now is late (M2), so a reason is asked first. */
  notice: { late: boolean, days: number } | null
  /** GV-23.7: the minutes' latest version and whether it waits for approval, for members and managers. */
  minutes?: MinutesState | null
}

export interface MinutesState { latest: number | null, waiting: boolean, maySignOff: boolean }

/** Your meetings (M4): a meeting the reader is on the list for, their own attendance and its calendar file. */
export interface MyMeeting extends MeetingRow { mine: AttendanceStatus, where: string | null, calendar: string }

// Actions (GV-29, X1 to X4): what a meeting agreed, owned by a post or a person.
export const ACTION_STATES = ['open', 'done', 'dropped'] as const
export const ACTION_LIMITS = { words: 1000, note: 500 } as const // not-policy: the data model's column limits
export type ActionState = typeof ACTION_STATES[number]

export interface ActionRow {
  id: string
  bodyId: string
  bodyName: string
  meetingId: string | null
  meetingTitle: string | null
  itemId: string | null
  words: string
  ownerPostId: string | null
  ownerAccountId: string | null
  /** The post's name, or the person's. */
  owner: string
  dueOn: string | null
  state: ActionState
  closedAt: number | null
  closeNote: string | null
  overdue: boolean
  /** X4: a person who holds no post of the body any more. */
  needsNewOwner: boolean
}
