// Terms of office (part 3, rules T1 to T8; GV-02, GV-03, GV-06). A term is never changed: ending one
// is a row in governance_term_ends. The last day is the earlier of the planned end and an early end;
// a term is in office from the start of its first day to the end of its last, in the theatre's dates.
import { z } from 'zod'
import { all, first, newId, nowMs, ownRecordExempt, refuse, requirements, siteUrl, today, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import { previousDate } from '#kit/clock'
import { accountLabel, canonicalAccount, notify } from '#modules/core'
import { CAPACITIES, END_REASONS, LIMITS } from '../shared/governance'
import type { EndReason, PostRow, TermRow } from '../shared/governance'
import { optionalText } from './patch'
import { addDays, defaultEnd } from './term-dates'
import { requirePost } from './posts'
import { requireBody } from './bodies'

export const LAST_DAY = 'CASE WHEN e.ended_on IS NOT NULL AND (t.ends_on IS NULL OR e.ended_on < t.ends_on) THEN e.ended_on ELSE t.ends_on END'
const FOREVER = '\'9999-12-31\''
const CANONICAL = 'coalesce(a.merged_into_id, t.account_id)'
const FROM_TERMS = 'FROM governance_terms t LEFT JOIN governance_term_ends e ON e.term_id = t.id LEFT JOIN core_accounts a ON a.id = t.account_id'
/** Terms of a post overlapping the days ?2 to ?3 (null: open-ended). */
const OVERLAPPING = `t.post_id = ?1 AND t.starts_on <= coalesce(?3, ${FOREVER}) AND coalesce(${LAST_DAY}, ${FOREVER}) >= ?2`

export const termInput = z.object({
  accountId: z.string().min(1),
  capacity: z.enum(CAPACITIES),
  startsOn: z.iso.date(),
  endsOn: z.iso.date().nullable().optional(),
})
export const endInput = z.object({ endedOn: z.iso.date(), reason: z.enum(END_REASONS) })
export const resignInput = z.object({ endedOn: z.iso.date().optional() })
export const listingInput = z.object({
  showName: z.boolean(),
  displayName: optionalText(LIMITS.displayName),
  bio: optionalText(LIMITS.bio),
})

async function plannedEnd(post: PostRow, startsOn: string, given: string | null | undefined): Promise<string | null> {
  if (given !== undefined) return given
  const yearEnd = await useSetting('core.organisation.year-end') as string | null
  if (post.termRule === 'year_end' && !yearEnd)
    refuse('governance.term.year-end-unset', 'The theatre has not set its committee year end.', { status: 422, remedy: 'An admin sets it in Admin, on the Theatre page.' })
  return defaultEnd(post, startsOn, yearEnd)
}

/** T2: each of the post's requirements, checked for the holder now; the first not met refuses. */
async function checkRequirements(post: PostRow, accountId: string): Promise<void> {
  if (!post.requirements.length) return
  const answers = await requirements.check({ accounts: [accountId], refs: post.requirements, whenUnavailable: 'met' })
  const failed = answers.find(a => a.verdict === 'not-met')
  if (failed) refuse('governance.term.requirement', failed.reason ?? `This person does not meet what ${post.name} needs.`, { status: 422, fields: { accountId: 'Does not meet a requirement.' } })
}

/** T3: nobody records, ends or extends a term of their own, except an Owner. */
export async function refuseOwnTerm(actor: Actor, accountId: string): Promise<void> {
  if (!actor.accountId || await canonicalAccount(actor.accountId) !== await canonicalAccount(accountId)) return
  if (await ownRecordExempt(actor)) return
  refuse('core.access.own-record', 'You cannot record or end your own term of office.', { status: 403, remedy: 'Ask someone else who manages the committee.' })
}

async function holdersInTheWay(post: PostRow, startsOn: string, endsOn: string | null): Promise<{ accountIds: string[], names: string[] }> {
  const rows = await all<{ id: string }>(`SELECT DISTINCT ${CANONICAL} AS id ${FROM_TERMS} WHERE ${OVERLAPPING}`, post.id, startsOn, endsOn)
  const accountIds = rows.map(r => r.id)
  return { accountIds, names: await Promise.all(accountIds.map(id => accountLabel(id))) }
}

export interface RecordOptions { source?: string, recordedBy?: string | null, skipOwnCheck?: boolean }

/** GV-02: one person in one post, guarded by T1 to T4. Returns the new term's id. */
export async function recordTerm(unit: UnitView, actor: Actor, post: PostRow, input: z.infer<typeof termInput> & RecordOptions): Promise<string> {
  const options = input
  if (post.archived) refuse('governance.post.archived', `${post.name} is archived.`, { status: 409, remedy: 'Restore it first.' })
  if (!options.skipOwnCheck) await refuseOwnTerm(actor, input.accountId)
  const endsOn = await plannedEnd(post, input.startsOn, input.endsOn)
  if (endsOn !== null && endsOn < input.startsOn) refuse('governance.term.ends-before-start', 'A term cannot end before it starts.', { status: 422, fields: { endsOn: 'On or after the start.' } })
  if (post.termRule !== 'open' && endsOn === null) refuse('governance.term.end-needed', 'Say when this term ends.', { status: 422, fields: { endsOn: 'Needed for this post.' } })
  const accountId = await canonicalAccount(input.accountId)
  const inTheWay = await holdersInTheWay(post, input.startsOn, endsOn)
  if (inTheWay.accountIds.includes(accountId))
    refuse('governance.term.already-held', 'This person already holds the post for some of those dates.', { status: 409, fields: { accountId: 'Already holds it.' } })
  const full = { code: 'governance.term.seats-full', reason: `${post.name} has no seat free for those dates: ${inTheWay.names.join(', ') || 'another term was recorded just now'}.`, remedy: 'End a term first, or change the dates.', fields: { startsOn: 'No seat free.' } }
  if (inTheWay.accountIds.length >= post.seats) refuse(full.code, full.reason, { status: 409, remedy: full.remedy, fields: full.fields })
  await checkRequirements(post, accountId)
  const id = newId('gvt')
  unit.add({
    sql: `INSERT INTO governance_terms (id, post_id, account_id, capacity, starts_on, ends_on, source, recorded_by, created_at)
          SELECT ?4, ?1, ?5, ?6, ?2, ?3, ?7, ?8, ?9
          WHERE (SELECT count(DISTINCT ${CANONICAL}) ${FROM_TERMS} WHERE ${OVERLAPPING}) < ?10
            AND EXISTS (SELECT 1 FROM governance_posts p JOIN governance_bodies b ON b.id = p.body_id WHERE p.id = ?1 AND p.archived_at IS NULL AND b.archived_at IS NULL)`,
    params: [post.id, input.startsOn, endsOn, id, accountId, input.capacity, options.source ?? null, options.recordedBy ?? actor.accountId, nowMs(), post.seats],
  }).expect(1, full)
  if (await useSetting('governance.committee.listing-default') === 'shown')
    unit.add({ sql: 'INSERT INTO governance_term_listings (term_id, show_name, created_at, updated_at) VALUES (?, 1, ?, ?)', params: [id, nowMs(), nowMs()] })
  unit.audit({ action: 'create', record: ['governance.term', id], detail: { postId: post.id, capacity: input.capacity, startsOn: input.startsOn, endsOn, source: options.source?.split(':') ?? null } })
  unit.announce('governance.term.started', { termId: id, postId: post.id, bodyId: post.bodyId, capacity: input.capacity, startsOn: input.startsOn }, { record: ['governance.post', post.id] })
  await tellHolder(unit, post, id, accountId)
  return id
}

/** GV-06.1: the new holder is told, and asked how they are listed on the public page. */
async function tellHolder(unit: UnitView, post: PostRow, termId: string, accountId: string): Promise<void> {
  const body = await requireBody(post.bodyId)
  await notify(unit, 'governance.term-started', { to: accountId, variables: { post: post.name, body: body.name, link: await siteUrl('/account/posts') }, subject: ['governance.term', termId], dedupeKey: `term-started:${termId}` })
}

export interface Term { id: string, postId: string, accountId: string, startsOn: string, endsOn: string | null, endedOn: string | null }

export async function requireTerm(id: string): Promise<Term> {
  const row = await first<Term>('SELECT t.id, t.post_id AS postId, t.account_id AS accountId, t.starts_on AS startsOn, t.ends_on AS endsOn, e.ended_on AS endedOn FROM governance_terms t LEFT JOIN governance_term_ends e ON e.term_id = t.id WHERE t.id = ?', id)
  if (!row) refuse('core.not-found', 'There is no such term.', { status: 404 })
  return row!
}

/** Distinct holders of a post in office on a day. */
async function holdersOn(postId: string, day: string): Promise<number> {
  const row = await first<{ n: number }>(`SELECT count(DISTINCT ${CANONICAL}) AS n ${FROM_TERMS} WHERE t.post_id = ?1 AND t.starts_on <= ?2 AND coalesce(${LAST_DAY}, ${FOREVER}) >= ?2`, postId, day)
  return row?.n ?? 0
}

/** T5 and T7: the one end row a term may have; a seat left empty before the planned end is announced. */
export async function endTerm(unit: UnitView, actor: Actor, term: Term, input: z.infer<typeof endInput>): Promise<void> {
  if (term.endedOn !== null) refuse('governance.term.ended', 'This term has already ended.', { status: 409, remedy: 'Reload the page.' })
  const inError = input.reason === 'recorded-in-error'
  const endedOn = inError ? previousDate(term.startsOn) : input.endedOn
  if (!inError && endedOn < term.startsOn) refuse('governance.term.end-before-start', 'A term cannot end before it started.', { status: 422, fields: { endedOn: `On or after ${term.startsOn}.` } })
  if (term.endsOn !== null && endedOn > term.endsOn) refuse('governance.term.end-after-planned', 'That is after the term was due to end anyway.', { status: 422, fields: { endedOn: `On or before ${term.endsOn}.` } })
  unit.add({
    sql: 'INSERT INTO governance_term_ends (term_id, ended_on, reason, ended_by, created_at) SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM governance_term_ends WHERE term_id = ?)',
    params: [term.id, endedOn, input.reason, actor.accountId ?? null, nowMs(), term.id],
  }).expect(1, { code: 'governance.term.ended', reason: 'This term has already ended.', remedy: 'Reload the page.' })
  unit.audit({ action: 'update', record: ['governance.term', term.id], detail: { ended: true, endedOn, reason: input.reason } })
  unit.announce('governance.term.ended', { termId: term.id, postId: term.postId, endedOn, reason: input.reason }, { record: ['governance.post', term.postId] })
  await announceVacancy(unit, term, endedOn)
}

async function announceVacancy(unit: UnitView, term: Term, endedOn: string): Promise<void> {
  if (term.endsOn !== null && endedOn >= term.endsOn) return
  const post = await requirePost(term.postId)
  const dayAfter = addDays(endedOn, 1)
  // This term still counts on dayAfter until the end row commits.
  const holding = await holdersOn(post.id, dayAfter) - (term.startsOn <= dayAfter ? 1 : 0)
  const vacancies = post.seats - holding
  if (vacancies > 0) unit.announce('governance.post.vacant', { postId: post.id, vacancies }, { record: ['governance.post', post.id] })
}

/** T6: the holder ends their own term from today onwards; the one self-service write on a term. */
export async function resign(unit: UnitView, actor: Actor, term: Term, input: z.infer<typeof resignInput>): Promise<void> {
  if (!actor.accountId || await canonicalAccount(actor.accountId) !== await canonicalAccount(term.accountId)) refuse('core.access.denied', 'Only the holder can resign this post.', { status: 403 })
  const on = await today()
  const endedOn = input.endedOn ?? on
  if (endedOn < on) refuse('governance.term.resign-past', 'You can resign from today onwards.', { status: 422, fields: { endedOn: `On or after ${on}.` } })
  await endTerm(unit, actor, term, { endedOn: endedOn < term.startsOn ? term.startsOn : endedOn, reason: 'resigned' })
}

/** T8: whether the holder is named publicly, and how; staff recording it are agreed_by. */
export async function setListing(unit: UnitView, actor: Actor, term: Term, input: z.infer<typeof listingInput>): Promise<void> {
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO governance_term_listings (term_id, show_name, display_name, bio, agreed_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT (term_id) DO UPDATE SET show_name = excluded.show_name, display_name = excluded.display_name, bio = excluded.bio, agreed_by = excluded.agreed_by, updated_at = excluded.updated_at`,
    params: [term.id, input.showName ? 1 : 0, input.displayName ?? null, input.bio ?? null, actor.accountId ?? null, at, at],
  })
  unit.audit({ action: 'update', record: ['governance.term', term.id], detail: { showName: input.showName } })
}

type Row = Omit<TermRow, 'name' | 'state' | 'showName'> & { showName: number | null }

/** A post's terms, newest first; recorded-in-error terms are left out, as they never held office. */
export async function termsOfPost(postId: string): Promise<TermRow[]> {
  const on = await today()
  const rows = await all<Row>(`SELECT t.id, t.post_id AS postId, ${CANONICAL} AS accountId, t.capacity, t.starts_on AS startsOn, t.ends_on AS endsOn,
      e.ended_on AS endedOn, e.reason AS endReason, ${LAST_DAY} AS lastDay, t.source, l.show_name AS showName
    ${FROM_TERMS} LEFT JOIN governance_term_listings l ON l.term_id = t.id
    WHERE t.post_id = ? AND (e.reason IS NULL OR e.reason <> 'recorded-in-error')
    ORDER BY t.starts_on DESC, t.id DESC`, postId)
  return Promise.all(rows.map(async ({ showName, ...r }) => ({
    ...r,
    endReason: r.endReason as EndReason | null,
    name: await accountLabel(r.accountId),
    showName: !!showName,
    state: r.startsOn > on ? 'upcoming' as const : r.lastDay !== null && r.lastDay < on ? 'ended' as const : 'in-office' as const,
  })))
}
