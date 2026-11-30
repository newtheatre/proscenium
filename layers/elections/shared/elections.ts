// Elections' fixed lists and lengths (docs/specs/elections, parts 2 and 3), shared by the tables, the
// services and the screens.
export const ELECTION_STATES = ['draft', 'scheduled', 'nominations', 'candidates', 'voting', 'closed', 'declared', 'final', 'cancelled'] as const
export type ElectionState = typeof ELECTION_STATES[number]
/** The states the clock moves an election through, in order (part 3, the election). */
export const RUNNING_STATES = ['scheduled', 'nominations', 'candidates', 'voting'] as const

export const OFFICIAL_ROLES = ['returning-officer', 'deputy', 'scrutineer', 'teller'] as const
export type OfficialRole = typeof OFFICIAL_ROLES[number]

export const CONTEST_KINDS = ['seats', 'motion'] as const
export const VOTING = ['ballot', 'show-of-hands'] as const
export const THRESHOLDS = ['majority', 'two-thirds', 'three-quarters'] as const
/** The methods Elections ships (C2); a theatre's own come through elections.method. */
export const METHODS = ['stv', 'plurality', 'approval', 'motion'] as const
export const SEAT_METHODS = ['stv', 'plurality', 'approval'] as const

export const NOMINATION_STATES = ['draft', 'awaiting-acceptance', 'awaiting-support', 'submitted', 'valid', 'rejected', 'withdrawn'] as const
export const SUPPORTER_KINDS = ['proposer', 'seconder'] as const
export const SUPPORTER_STATES = ['requested', 'confirmed', 'declined'] as const
export const CHANNELS = ['online', 'in-person'] as const
export const BALLOT_SOURCES = ['online', 'paper'] as const
export const RESULT_STATES = ['provisional', 'final', 'void'] as const
export const QUORUM_KINDS = ['none', 'count', 'share'] as const
export const AUDIENCES = ['members', 'public'] as const
export const TIE_HOW = ['app', 'room'] as const

export const LOG_ACTIONS = [
  'notice-published', 'nominations-opened', 'nominations-closed', 'eligible-counted', 'voter-added', 'voter-struck-off',
  'voting-opened', 'voting-extended', 'voting-closed', 'counted', 'tie-drawn', 'declared', 'challenged', 'made-final',
  'voided', 'cancelled', 'official-appointed', 'official-stood-down', 'changed', 'contest-withdrawn', 'accounts-merged',
  'nomination-decided', 'paper-entry-finished', 'tally-recorded', 'challenge-dismissed', 'applied', 'ballots-pruned',
] as const
export type LogAction = typeof LOG_ACTIONS[number]
export const ACTOR_ROLES = [...OFFICIAL_ROLES, 'system'] as const

// EL-20 (R3): why an official lets someone in or strikes them off; a code, since the log and audit keep no words.
export const REGISTER_REASONS = { add: ['membership-missed', 'other'], strike: ['not-entitled', 'duplicate-account', 'other'] } as const

export const LIMITS = {
  title: 120,
  notice: 5000,
  motionText: 5000,
  reason: 500,
  challenge: 2000,
  ballotName: 80,
  seats: 50,
  supporters: 10,
  refs: 20,
  speakingMinutes: 60,
  contests: 30,
  ref: 120,
  share: 10000,
  papers: 400,
  hands: 100000,
} as const // not-policy: lengths of the stored columns (part 2)
