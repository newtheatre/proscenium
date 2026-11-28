// What both sides of Governance agree on: field limits, the fixed lists and the shapes routes return.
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
