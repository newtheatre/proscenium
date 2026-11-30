// Subscribing and unsubscribing (part 3, "Subscription"): every move writes its consent record in the
// same unit, a members' list takes accounts only, and staff never reverse an audience unsubscribe.
import { sql, type SQL } from 'drizzle-orm'
import { inAccountScope, linkTokens, newId, nowMs, refuse, useDb, useSetting, type UnitView } from '#kit'
import type { ConsentAction, ConsentSource, SubscriptionSource, SubscriptionState, UnsubscribeReason } from '../shared/codes'
import { currentWording, listById, type ListRow } from './lists'

export type Subject = { accountId: string } | { email: string }

/** Sources where the address has not been proved to this system (part 3, "Double opt-in applies"). */
const UNPROVED: readonly SubscriptionSource[] = ['signup', 'form', 'import']
const FALLBACK_LOCALE = 'en-GB' // not-policy: the locale every list's wording is written in first

export interface SubscriptionRow {
  id: string
  list_id: string
  account_id: string | null
  email: string | null
  locale: string
  side: ListRow['side']
  state: SubscriptionState
  source: SubscriptionSource
  subscribed_at: number | null
  unsubscribed_at: number | null
  unsubscribe_reason: UnsubscribeReason | null
}

export const subjectColumns = (s: Subject): [string | null, string | null] => 'accountId' in s ? [s.accountId, null] : [null, s.email.toLowerCase()]
const subjectAccount = (s: Subject): string | null => 'accountId' in s ? s.accountId : null
const subjectIs = (s: Subject): SQL => 'accountId' in s ? inAccountScope('account_id', s.accountId) : sql`email = ${s.email.toLowerCase()} AND account_id IS NULL`

/** The person's row on a list, found through the account scope; a set-aside row is nobody's. */
export async function subscriptionOf(listId: string, subject: Subject): Promise<SubscriptionRow | undefined> {
  return (await useDb().all<SubscriptionRow>(sql`SELECT * FROM communications_subscriptions WHERE list_id = ${listId} AND ${subjectIs(subject)} ORDER BY created_at LIMIT 1`))[0]
}

interface Evidence { listId: string, subject: Subject, side: ListRow['side'], action: ConsentAction, source: ConsentSource, wordingId?: string | null, actorId?: string | null, statement?: string | null, origin?: { type: string, id: string } }

/** COM-05: one consent record, written in the unit that made the move. */
export function recordConsent(unit: UnitView, e: Evidence): void {
  const [accountId, email] = subjectColumns(e.subject)
  unit.add(sql`INSERT INTO communications_consent_records (id, list_id, account_id, email, side, action, source, wording_id, origin_type, origin_id, actor_id, statement, created_at)
    VALUES (${newId('ccon')}, ${e.listId}, ${accountId}, ${email}, ${e.side}, ${e.action}, ${e.source}, ${e.wordingId ?? null}, ${e.origin?.type ?? null}, ${e.origin?.id ?? null}, ${e.actorId ?? null}, ${e.statement ?? null}, ${nowMs()})`)
}

export interface SubscribeInput {
  listId: string
  subject: Subject
  locale: string
  source: SubscriptionSource
  /** Set when a member of staff adds the person; their account. */
  staffId?: string | null
  /** How consent was given, required of staff adding to an audience list. */
  statement?: string | null
  /** An import marked "reconfirm" asks the address again; any other import does not. */
  reconfirm?: boolean
  /** The address was proved by a link sent to it, so it is not asked again. */
  proved?: boolean
  origin?: { type: string, id: string }
}

export interface SubscribeResult {
  state: SubscriptionState
  /** Whether anything moved; a repeat of a sign-up already made changes nothing. */
  moved: boolean
  subscriptionId: string
  /** For a move to pending: the confirm token, to hand straight to the confirmation notice and nowhere else. */
  confirmToken?: string
}

function checkWho(list: ListRow, input: SubscribeInput): void {
  if (list.state !== 'active') refuse('communications.list.not-active', 'This list is archived.', { status: 409 })
  if (list.join_mode === 'automatic') refuse('communications.list.automatic', 'People are on this list because of who they are, not by joining it.', { status: 409 })
  if (list.join_mode === 'staff-only' && !input.staffId) refuse('communications.list.staff-only', 'Only staff add people to this list.', { status: 403 })
  if (list.side === 'members' && !('accountId' in input.subject)) refuse('communications.list.members-only', 'A members\' list takes accounts only.', { status: 422 })
  if (input.staffId && list.side === 'audience' && list.join_mode === 'open' && !input.statement?.trim())
    refuse('communications.subscriber.statement', 'Say how this person gave their consent.', { status: 422, fields: { statement: 'communications.subscriber.statement' } })
}

async function doubleOptIn(list: ListRow, input: SubscribeInput): Promise<boolean> {
  if (!('email' in input.subject) || !UNPROVED.includes(input.source) || input.proved) return false
  if (input.source === 'import' && !input.reconfirm) return false
  return list.double_opt_in === null ? !!await useSetting('communications.consent.double-opt-in') : list.double_opt_in === 1
}

async function wordingFor(list: ListRow, locale: string): Promise<string | null> {
  if (list.basis !== 'consent') return null
  const wording = await currentWording(list.id, locale) ?? await currentWording(list.id, FALLBACK_LOCALE)
  if (!wording) refuse('communications.list.no-wording', 'This list has no consent wording yet.', { status: 409, remedy: 'Write the sentence people agree to on the list\'s page first.' })
  return wording.id
}

interface Move { list: ListRow, input: SubscribeInput, existing: SubscriptionRow | undefined, pending: boolean }

/** The row's write: a rejoin of the row there, guarded on its state, or a new row. */
async function writeMove(unit: UnitView, { list, input, existing, pending }: Move): Promise<{ id: string, token?: string }> {
  const at = nowMs()
  const token = pending ? await linkTokens.issue() : null
  const expires = token ? at + Number(await useSetting('communications.consent.confirm-window')) * 1000 : null // not-policy: seconds to milliseconds
  const state: SubscriptionState = pending ? 'pending' : 'subscribed'
  const subscribedAt = pending ? null : at
  const guard = { code: 'communications.subscriber.changed', reason: 'This subscription changed meanwhile.', remedy: 'Look again and try once more.' }
  if (existing) {
    unit.add(sql`UPDATE communications_subscriptions SET state = ${state}, source = ${input.source}, locale = ${input.locale}, confirm_token_hash = ${token?.hash ?? null}, confirm_expires_at = ${expires},
      subscribed_at = ${subscribedAt}, unsubscribed_at = NULL, unsubscribe_reason = NULL, updated_at = ${at} WHERE id = ${existing.id} AND state = ${existing.state}`).expect(1, guard)
    return { id: existing.id, token: token?.token }
  }
  const id = newId('csub')
  const [accountId, email] = subjectColumns(input.subject)
  unit.add(sql`INSERT INTO communications_subscriptions (id, list_id, account_id, email, locale, side, state, source, confirm_token_hash, confirm_expires_at, subscribed_at, created_at, updated_at)
    VALUES (${id}, ${list.id}, ${accountId}, ${email}, ${input.locale}, ${list.side}, ${state}, ${input.source}, ${token?.hash ?? null}, ${expires}, ${subscribedAt}, ${at}, ${at}) ON CONFLICT DO NOTHING`).expect(1, guard)
  return { id, token: token?.token }
}

/** A new pending or subscribed row, or a rejoin of an unsubscribed one; a subscribed row is left alone. */
export async function subscribe(unit: UnitView, input: SubscribeInput): Promise<SubscribeResult> {
  const list = await listById(input.listId)
  checkWho(list, input)
  const wordingId = await wordingFor(list, input.locale)
  const existing = await subscriptionOf(list.id, input.subject)
  if (existing?.state === 'subscribed') return { state: 'subscribed', moved: false, subscriptionId: existing.id }
  if (existing?.state === 'unsubscribed' && input.staffId && list.side === 'audience')
    refuse('communications.subscriber.rejoin', 'Only the person can rejoin a list they left.', { status: 409 })
  const pending = await doubleOptIn(list, input)
  const { id, token: confirmToken } = await writeMove(unit, { list, input, existing, pending })
  const state: SubscriptionState = pending ? 'pending' : 'subscribed'
  recordConsent(unit, { listId: list.id, subject: input.subject, side: list.side, action: pending ? 'requested' : 'granted', source: input.source, wordingId, actorId: input.staffId, statement: input.statement, origin: input.origin })
  unit.audit({ action: 'state', record: ['communications.list', list.id], subject: subjectAccount(input.subject), detail: { state, source: input.source } })
  return { state, moved: true, subscriptionId: id, confirmToken }
}

const CONSENT_SOURCE_OF: Record<UnsubscribeReason, ConsentSource> = { 'link': 'link', 'mail-client': 'mail-client', 'account': 'account', 'staff': 'staff', 'topic-off': 'topic-off', 'complaint': 'complaint' }

export interface UnsubscribeInput { listId: string, subject: Subject, reason: UnsubscribeReason, actorId?: string | null, locale?: string }

/**
 * Always allowed (part 3). Leaving an automatic list with no row yet writes one, unsubscribed, as
 * the opt-out the source is read against. Answers whether anything moved.
 */
export async function unsubscribe(unit: UnitView, input: UnsubscribeInput): Promise<boolean> {
  const list = await listById(input.listId)
  const existing = await subscriptionOf(list.id, input.subject)
  if (existing?.state === 'unsubscribed') return false
  const at = nowMs()
  if (existing) {
    unit.add(sql`UPDATE communications_subscriptions SET state = 'unsubscribed', unsubscribed_at = ${at}, unsubscribe_reason = ${input.reason}, confirm_token_hash = NULL, confirm_expires_at = NULL, updated_at = ${at}
      WHERE id = ${existing.id} AND state <> 'unsubscribed'`)
  }
  else {
    if (list.join_mode !== 'automatic') return false
    const [accountId, email] = subjectColumns(input.subject)
    unit.add(sql`INSERT INTO communications_subscriptions (id, list_id, account_id, email, locale, side, state, source, unsubscribed_at, unsubscribe_reason, created_at, updated_at)
      VALUES (${newId('csub')}, ${list.id}, ${accountId}, ${email}, ${input.locale ?? FALLBACK_LOCALE}, ${list.side}, 'unsubscribed', 'account', ${at}, ${input.reason}, ${at}, ${at}) ON CONFLICT DO NOTHING`)
  }
  recordConsent(unit, { listId: list.id, subject: input.subject, side: list.side, action: 'withdrawn', source: CONSENT_SOURCE_OF[input.reason], actorId: input.actorId })
  unit.audit({ action: 'state', record: ['communications.list', list.id], subject: subjectAccount(input.subject), detail: { state: 'unsubscribed', reason: input.reason } })
  return true
}

/** Undoing an opt-out from an automatic list (S12): the row that held the person out goes, and a granted record says why. */
export async function optBackIn(unit: UnitView, listId: string, accountId: string): Promise<boolean> {
  const list = await listById(listId)
  if (list.join_mode !== 'automatic') return false
  const existing = await subscriptionOf(list.id, { accountId })
  if (existing?.state !== 'unsubscribed') return false
  unit.add(sql`DELETE FROM communications_subscriptions WHERE id = ${existing.id} AND state = 'unsubscribed'`).expect(1)
  recordConsent(unit, { listId: list.id, subject: { accountId }, side: list.side, action: 'granted', source: 'account' })
  unit.audit({ action: 'state', record: ['communications.list', list.id], subject: accountId, detail: { state: 'subscribed', source: 'account' } })
  return true
}

export interface OfferedList { id: string, key: string, name: string, description: string | null, wording: { id: string, text: string } | null, state: SubscriptionState | null }

/** The open lists on one side a person may join, with the wording to show and where they stand. */
export async function listsOffered(side: ListRow['side'], subject: Subject | null, locale: string): Promise<OfferedList[]> {
  const lists = await useDb().all<ListRow>(sql`SELECT * FROM communications_lists WHERE side = ${side} AND join_mode = 'open' AND state = 'active' ORDER BY name`)
  const out: OfferedList[] = []
  for (const list of lists) {
    const wording = await currentWording(list.id, locale) ?? await currentWording(list.id, FALLBACK_LOCALE)
    const row = subject ? await subscriptionOf(list.id, subject) : undefined
    out.push({ id: list.id, key: list.key, name: list.name, description: list.description, wording: wording ? { id: wording.id, text: wording.text } : null, state: row?.state ?? null })
  }
  return out
}
