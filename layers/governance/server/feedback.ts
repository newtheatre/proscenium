// Feedback (GV-10, GV-11; rules F1 to F3): a staff screen's report of a problem or an idea, and its
// triage. A report moves out of new once and never back; each move is conditional on the state seen.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { waitRemedy } from '#kit/ratelimit'
import { accountLabel } from '#modules/core'
import { FEEDBACK_KINDS, FEEDBACK_LIMITS, FEEDBACK_MOVES, FEEDBACK_SHELLS, FEEDBACK_STATES } from '../shared/governance'
import type { FeedbackKind, FeedbackShell, FeedbackState } from '../shared/governance'

const DAY_MS = 86_400_000 // not-policy: the limit counts the last day, rolling

/** feedback-drops-query-string: a path keeps no query or fragment, which may carry personal data. */
export function pathOnly(path: string): string {
  return path.split(/[?#]/)[0] || '/'
}

const path = z.string().trim().min(1).max(FEEDBACK_LIMITS.pagePath).transform(pathOnly).refine(p => p.startsWith('/'), 'A path inside the site.')
const failure = z.object({ method: z.string().max(10), path, status: z.number().int().min(0).max(599), at: z.number().int() }) // not-policy: HTTP status codes

export const feedbackInput = z.object({
  kind: z.enum(FEEDBACK_KINDS),
  body: z.string().trim().min(1).max(FEEDBACK_LIMITS.body),
  pagePath: path,
  shell: z.enum(FEEDBACK_SHELLS),
  module: z.string().regex(/^[a-z][a-z0-9-]*$/).max(60).nullable().optional(), // not-policy: a module id's shape
  recentFailures: z.array(failure).max(FEEDBACK_LIMITS.failures).default([]),
})

/** F1: at most governance.feedback.per-day reports in any day, claimed by a conditional insert. */
export async function sendFeedback(unit: UnitView, actor: Actor, input: z.infer<typeof feedbackInput>, userAgent: string | null): Promise<string> {
  const shells = await useSetting('governance.feedback.shells') as string[]
  if (!shells.includes(input.shell)) refuse('governance.feedback.not-here', 'Feedback is not taken from this part of the site.', { status: 403 })
  const accountId = actor.accountId!
  const limit = await useSetting('governance.feedback.per-day') as number
  const at = nowMs()
  const id = newId('gvf')
  const reset = await resetTime(accountId, at, limit)
  unit.add({
    sql: `INSERT INTO governance_feedback (id, reporter_id, kind, body, page_path, shell, module, user_agent, recent_failures, created_at, updated_at)
          SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10 WHERE (SELECT count(*) FROM governance_feedback WHERE reporter_id IN (${accountScopeSql('?2')}) AND created_at > ?11) < ?12`,
    params: [id, accountId, input.kind, input.body, input.pagePath, input.shell, input.module ?? null, userAgent?.slice(0, FEEDBACK_LIMITS.userAgent) ?? null,
      JSON.stringify(input.recentFailures), at, at - DAY_MS, limit],
  }).expect(1, { code: 'governance.feedback.limit', reason: 'You have sent as many reports as you can in a day.', remedy: waitRemedy(Math.ceil((reset - at) / 1000)) }) // not-policy: milliseconds to seconds
  unit.audit({ action: 'create', record: ['governance.feedback', id], detail: { kind: input.kind, shell: input.shell } })
  unit.announce('governance.feedback.received', { feedbackId: id, kind: input.kind, shell: input.shell, module: input.module ?? null }, { record: ['governance.feedback', id] })
  return id
}

/** When the oldest report in the last day leaves it, so one more may be sent. */
async function resetTime(accountId: string, at: number, limit: number): Promise<number> {
  const row = await first<{ at: number }>(
    `SELECT created_at AS at FROM governance_feedback WHERE reporter_id IN (${accountScopeSql('?1')}) AND created_at > ?2 ORDER BY created_at DESC LIMIT 1 OFFSET ?3`,
    accountId, at - DAY_MS, limit - 1)
  return (row?.at ?? at) + DAY_MS
}

export interface FeedbackRow {
  id: string
  kind: FeedbackKind
  body: string
  pagePath: string
  shell: FeedbackShell
  module: string | null
  userAgent: string | null
  recentFailures: { method: string, path: string, status: number, at: number }[]
  state: FeedbackState
  forwardedRef: string | null
  triageNote: string | null
  reporter: string
  handledBy: string | null
  handledAt: number | null
  createdAt: number
}

type Raw = Omit<FeedbackRow, 'reporter' | 'handledBy' | 'recentFailures'> & { reporterId: string, handler: string | null, recentFailures: string | null }

/** GV-11.1: new reports first, then the rest, newest first within each. */
export async function feedbackQueue(state?: FeedbackState): Promise<FeedbackRow[]> {
  const rows = await all<Raw>(
    `SELECT id, kind, body, page_path AS pagePath, shell, module, user_agent AS userAgent, recent_failures AS recentFailures, state, forwarded_ref AS forwardedRef,
        triage_note AS triageNote, reporter_id AS reporterId, handled_by AS handler, handled_at AS handledAt, created_at AS createdAt
      FROM governance_feedback WHERE ?1 IS NULL OR state = ?1 ORDER BY state = 'new' DESC, created_at DESC, id LIMIT 200`, state ?? null) // not-policy: a page of the queue
  return Promise.all(rows.map(async ({ reporterId, handler, recentFailures, ...r }) => ({
    ...r,
    recentFailures: (recentFailures ? JSON.parse(recentFailures) : []) as FeedbackRow['recentFailures'],
    reporter: await accountLabel(reporterId),
    handledBy: handler ? await accountLabel(handler) : null,
  })))
}

export const triageInput = z.object({
  to: z.enum(FEEDBACK_STATES).exclude(['new']),
  // Opened from the queue, so only a web address: never javascript: or data:.
  forwardedRef: z.string().trim().url().regex(/^https?:\/\//i, 'Paste a web address.').max(FEEDBACK_LIMITS.ref).optional(),
  note: z.string().trim().max(FEEDBACK_LIMITS.note).optional(),
})

/** F2, F3: a move is conditional on a state it may come from, so two triagers cannot both make it. */
export function triageFeedback(unit: UnitView, actor: Actor, id: string, input: z.infer<typeof triageInput>): void {
  if (input.to === 'forwarded' && !input.forwardedRef)
    refuse('governance.feedback.needs-link', 'Add the link to where the report was forwarded.', { status: 422, fields: { forwardedRef: 'Paste the link.' } })
  const from = FEEDBACK_MOVES[input.to]
  const at = nowMs()
  unit.add({
    sql: `UPDATE governance_feedback SET state = ?, forwarded_ref = coalesce(?, forwarded_ref), triage_note = coalesce(?, triage_note),
            handled_by = coalesce(handled_by, ?), handled_at = coalesce(handled_at, ?), updated_at = ?
          WHERE id = ? AND state IN (SELECT value FROM json_each(?))`,
    params: [input.to, input.forwardedRef ?? null, input.note || null, actor.accountId ?? null, at, at, id, JSON.stringify(from)],
  }).expect(1, { code: 'governance.feedback.moved', reason: 'Someone else has moved this report on since you opened it.', remedy: 'Reload to see where it stands.' })
  unit.audit({ action: 'state', record: ['governance.feedback', id], detail: { to: input.to } })
}
