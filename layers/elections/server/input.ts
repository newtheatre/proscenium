// The shapes Elections' routes accept. Nothing here imports server code, so a screen checks its form
// with the schema its route uses.
import { z } from 'zod'
import { AUDIENCES, CONTEST_KINDS, LIMITS, METHODS, QUORUM_KINDS, REGISTER_REASONS, SUPPORTER_KINDS, THRESHOLDS, VOTING } from '../shared/elections'

const instant = z.number().int().positive()

export const electionInput = z.object({
  title: z.string().trim().min(1).max(LIMITS.title),
  notice: z.string().trim().max(LIMITS.notice).nullable().optional(),
  electorateRefs: z.array(z.string().min(1).max(LIMITS.ref)).min(1).max(LIMITS.refs).optional(),
  nominationsOpenAt: instant.nullable().optional(),
  nominationsCloseAt: instant.nullable().optional(),
  votingOpensAt: instant,
  votingClosesAt: instant,
  meetingAt: instant.nullable().optional(),
  meetingVenueId: z.string().min(1).nullable().optional(),
  quorumKind: z.enum(QUORUM_KINDS).default('none'),
  quorumValue: z.number().int().min(1).max(LIMITS.share).nullable().optional(),
  resultsAudience: z.enum(AUDIENCES).optional(),
  receipts: z.boolean().optional(),
})
export type ElectionInput = z.infer<typeof electionInput>

export const cancelInput = z.object({ reason: z.string().trim().min(1).max(LIMITS.reason) })

export const extendInput = z.object({ votingClosesAt: instant, reason: z.string().trim().min(1).max(LIMITS.reason) })
export type ExtendInput = z.infer<typeof extendInput>

export const contestInput = z.object({
  kind: z.enum(CONTEST_KINDS),
  title: z.string().trim().min(1).max(LIMITS.title),
  subjectRef: z.string().min(1).max(LIMITS.ref).nullable().optional(),
  motionText: z.string().trim().min(1).max(LIMITS.motionText).nullable().optional(),
  seats: z.number().int().min(1).max(LIMITS.seats).default(1),
  method: z.enum(METHODS).optional(),
  threshold: z.enum(THRESHOLDS).nullable().optional(),
  voting: z.enum(VOTING).default('ballot'),
  includeRon: z.boolean().optional(),
  candidateRefs: z.array(z.string().min(1).max(LIMITS.ref)).max(LIMITS.refs).optional(),
  proposersNeeded: z.number().int().min(0).max(LIMITS.supporters).default(0),
  secondersNeeded: z.number().int().min(0).max(LIMITS.supporters).default(0),
  termFrom: z.iso.date().nullable().optional(),
  termTo: z.iso.date().nullable().optional(),
  speakingMinutes: z.number().int().min(1).max(LIMITS.speakingMinutes).nullable().optional(),
})
export type ContestInput = z.infer<typeof contestInput>

export const standInput = z.object({
  ballotName: z.string().trim().min(1).max(LIMITS.ballotName),
  manifesto: z.string().trim().max(LIMITS.notice).nullable().optional(),
})
export type StandInput = z.infer<typeof standInput>

// The nominee is chosen by name from the electorate (accountId); an address still works for older callers.
export const nominateInput = z.object({
  accountId: z.string().trim().min(1).max(64).optional(), // not-policy: longer than any id
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)).optional(), // not-policy: the longest address there is
  ballotName: z.string().trim().min(1).max(LIMITS.ballotName),
}).refine(v => !!v.accountId !== !!v.email, { message: 'Choose who you are nominating.', path: ['accountId'] })
export type NominateInput = z.infer<typeof nominateInput>
export const nominationAnswerInput = z.object({ answer: z.enum(['accept', 'decline']) })
export const supportInput = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)), // not-policy: the longest address there is
  kind: z.enum(SUPPORTER_KINDS),
})
export type SupportInput = z.infer<typeof supportInput>

export const decideInput = z.object({
  decision: z.enum(['valid', 'rejected']),
  reason: z.string().trim().min(1).max(LIMITS.reason).nullable().optional(),
}).refine(d => d.decision === 'valid' || !!d.reason, { path: ['reason'], message: 'Say why, for the nominee.' })

export const challengeInput = z.object({ text: z.string().trim().min(1).max(LIMITS.challenge) })
export const answerInput = z.object({
  answer: z.enum(['dismiss', 'recount', 'void']),
  reason: z.string().trim().min(1).max(LIMITS.reason).nullable().optional(),
}).refine(a => a.answer === 'dismiss' || !!a.reason, { path: ['reason'], message: 'Say why; it is shown with a result set aside.' })
export type AnswerInput = z.infer<typeof answerInput>

export const papersInput = z.object({
  papers: z.array(z.object({ choices: z.array(z.string().min(1).max(LIMITS.ref)).max(LIMITS.seats + 1), spoilt: z.boolean().default(false) })).min(1).max(LIMITS.papers),
})
export type PapersInput = z.infer<typeof papersInput>

const hands = z.number().int().min(0).max(LIMITS.hands)
export const tallyInput = z.object({ for: hands, against: hands, abstain: hands })
export type TallyInput = z.infer<typeof tallyInput>

export const registerInput = z.discriminatedUnion('change', [
  z.object({ accountId: z.string().min(1), change: z.literal('add'), reason: z.enum(REGISTER_REASONS.add) }),
  z.object({ accountId: z.string().min(1), change: z.literal('strike'), reason: z.enum(REGISTER_REASONS.strike) }),
])
export type RegisterInput = z.infer<typeof registerInput>
