// The links a person follows without signing in (COM-03, COM-04, COM-07, COM-09): confirm, manage
// and preferences. A wrong, used or out-of-date link of any kind gets the one answer.
import { sql } from 'drizzle-orm'
import { linkTokens, nowMs, refuse, siteUrl, useDb, useSetting, type UnitView } from '#kit'
import { signing } from '#kit/signing'
import { addressFor, notifyAddress, setTopic } from '#modules/core'
import type { Side, SubscriptionState } from '../shared/codes'
import type { ManageView, PreferencesView } from '../shared/views'
import { listById } from './lists'
import { consentRecords } from './db/schema'
import { listsOffered, recordConsent, subjectColumns, subscribe, unsubscribe, type Subject, type SubscriptionRow } from './subscriptions'

export const MANAGE_PURPOSE = 'communications.leave'
const RADIX = 36 // not-policy: the expiry is written in base 36 to keep the link short
const MANAGE_LIFE_MS = 2 * 365 * 86_400_000 // not-policy: COM-07's two years for the manage link
const PREFERENCES_LIFE_MS = 86_400_000 // not-policy: COM-07's 24 hours for the preferences link
const TOPIC: Record<Side, string> = { audience: 'communications.audience-mailings', members: 'communications.member-mailings' }

const NO_LINK = { code: 'communications.link.invalid', reason: 'This link does not work any more. It may have been used already, or be out of date.', remedy: 'Sign up again on the website, or use the link in a more recent email from us.' }
function noLink(): never {
  return refuse(NO_LINK.code, NO_LINK.reason, { status: 404, remedy: NO_LINK.remedy })
}

const subjectOf = (row: SubscriptionRow): Subject => row.account_id ? { accountId: row.account_id } : { email: row.email! }

async function rowWhere(where: ReturnType<typeof sql>): Promise<SubscriptionRow & { confirm_expires_at: number | null, preferences_expires_at: number | null } | undefined> {
  return (await useDb().all<SubscriptionRow & { confirm_expires_at: number | null, preferences_expires_at: number | null }>(sql`SELECT * FROM communications_subscriptions WHERE ${where} AND set_aside_merge_id IS NULL`))[0]
}

// A manage link is `<id>.<expiry>.<key>.<signature>`, signed under the module's own purpose (T2).
const signedPart = (id: string, expires: string, keyId: string) => `${MANAGE_PURPOSE}.${id}.${expires}.${keyId}`

/** The manage link for a subscription, for the confirmation, the export and every mailing. */
export async function manageLink(subscriptionId: string): Promise<string> {
  const expires = Math.floor(nowMs() + MANAGE_LIFE_MS).toString(RADIX)
  const { keyId, signature } = await signing.sign(MANAGE_PURPOSE, keyId => signedPart(subscriptionId, expires, keyId))
  return siteUrl(`/mailing/manage/${subscriptionId}.${expires}.${keyId}.${signature}`)
}

/** The subscription a manage token names, or null for one that is wrong or out of date. */
async function managedId(token: string): Promise<string | null> {
  const [id, expires, keyId, signature, ...rest] = token.split('.')
  if (!id || !expires || !keyId || !signature || rest.length || Number.parseInt(expires, RADIX) <= nowMs()) return null
  return await signing.verify(MANAGE_PURPOSE, keyId, signedPart(id, expires, keyId), signature) ? id : null
}

/** The address a link about this row is sent to: its own, or its account's. */
async function addressOf(row: SubscriptionRow): Promise<string | null> {
  return row.email ?? (row.account_id ? await addressFor(row.account_id, row.side) : null)
}

/** COM-03: the confirmation for a pending row, carrying the confirm link and the manage link. */
export async function sendConfirmation(unit: UnitView, row: { id: string, list_id: string, email: string, locale: string }, token: string): Promise<void> {
  const list = await listById(row.list_id)
  await notifyAddress(unit, 'communications.subscription.confirm', {
    address: row.email,
    locale: row.locale,
    variables: { list: list.name, link: await siteUrl(`/mailing/confirm/${token}`), manage: await manageLink(row.id) },
    record: ['communications.list', list.id],
  })
}

/** COM-03: an address already on the list is told so, with its manage link; the sign-up answers the same either way. */
export async function sendAlreadySubscribed(unit: UnitView, row: SubscriptionRow): Promise<void> {
  const address = await addressOf(row)
  if (!address) return
  await sendWithManageLink(unit, 'communications.subscription.already', { address, row })
}

/** COM-03 with double opt-in off: the address joined at once, so it is told so and given its manage link. */
export async function sendJoined(unit: UnitView, row: { id: string, list_id: string, email: string, locale: string }): Promise<void> {
  await sendWithManageLink(unit, 'communications.subscription.joined', { address: row.email, row })
}

async function sendWithManageLink(unit: UnitView, type: string, { address, row }: { address: string, row: { id: string, list_id: string, locale: string } }): Promise<void> {
  const list = await listById(row.list_id)
  await notifyAddress(unit, type, { address, locale: row.locale, variables: { list: list.name, manage: await manageLink(row.id) }, record: ['communications.list', list.id] })
}

const confirmWindowMs = async () => Number(await useSetting('communications.consent.confirm-window')) * 1000 // not-policy: seconds to milliseconds

async function pendingByToken(token: string) {
  return rowWhere(sql`confirm_token_hash = ${await linkTokens.hash(token)} AND state = 'pending'`)
}

/** S14: what a confirm link would confirm, before the button is pressed. */
export async function confirmView(token: string): Promise<{ list: string, expired: boolean }> {
  const row = await pendingByToken(token)
  if (!row) noLink()
  return { list: (await listById(row.list_id)).name, expired: (row.confirm_expires_at ?? 0) <= nowMs() }
}

/** COM-04: the pending row becomes subscribed, with a granted record naming the wording that was asked. */
export async function confirm(unit: UnitView, token: string): Promise<{ list: string, state: SubscriptionState }> {
  const row = await pendingByToken(token)
  const at = nowMs()
  if (!row || (row.confirm_expires_at ?? 0) <= at) noLink()
  const asked = (await useDb().all<{ wording_id: string | null }>(sql`SELECT wording_id FROM communications_consent_records
    WHERE list_id = ${row.list_id} AND email = ${row.email} AND action = 'requested' ORDER BY created_at DESC LIMIT 1`))[0]
  unit.add(sql`UPDATE communications_subscriptions SET state = 'subscribed', subscribed_at = ${at}, confirm_token_hash = NULL, confirm_expires_at = NULL, updated_at = ${at}
    WHERE id = ${row.id} AND state = 'pending' AND confirm_expires_at > ${at}`).expect(1, NO_LINK)
  recordConsent(unit, { listId: row.list_id, subject: subjectOf(row), side: row.side, action: 'granted', source: 'link', wordingId: asked?.wording_id ?? null })
  unit.audit({ action: 'state', record: ['communications.list', row.list_id], detail: { state: 'subscribed', source: 'link' } })
  return { list: (await listById(row.list_id)).name, state: 'subscribed' }
}

/** COM-04: an out-of-date confirm link, while its row is still waiting, sends a fresh one. */
export async function confirmAgain(unit: UnitView, token: string): Promise<void> {
  const row = await pendingByToken(token)
  const email = row?.email
  if (!row || !email) noLink()
  const fresh = await linkTokens.issue()
  const expires = nowMs() + await confirmWindowMs()
  unit.add(sql`UPDATE communications_subscriptions SET confirm_token_hash = ${fresh.hash}, confirm_expires_at = ${expires}, updated_at = ${nowMs()} WHERE id = ${row.id} AND state = 'pending'`).expect(1, NO_LINK)
  unit.audit({ action: 'update', record: ['communications.list', row.list_id], detail: { confirm: 'sent-again' } })
  await sendConfirmation(unit, { id: row.id, list_id: row.list_id, email, locale: row.locale }, fresh.token)
}

async function managedRow(token: string) {
  const id = await managedId(token)
  const row = id ? await rowWhere(sql`id = ${id}`) : undefined
  if (!row) noLink()
  return row
}

/** S15: the list the manage link names and where the person stands. No name or address is shown. */
export async function manageView(token: string): Promise<ManageView> {
  const row = await managedRow(token)
  return { list: (await listById(row.list_id)).name, side: row.side, state: row.state }
}

/** COM-07: "Leave this list", on a button press. Harmless to repeat. */
export async function leaveByLink(unit: UnitView, token: string): Promise<void> {
  const row = await managedRow(token)
  await unsubscribe(unit, { listId: row.list_id, subject: subjectOf(row), reason: 'link' })
}

/**
 * COM-09: "Stop all mailings". An account switches its side's topic off in core, so switching it back
 * restores its lists; an address has no preferences, so it leaves every list on that side.
 */
export async function stopAllByLink(unit: UnitView, token: string): Promise<void> {
  const row = await managedRow(token)
  if (row.account_id) {
    await setTopic(unit, row.account_id, row.side === 'members', TOPIC[row.side], false)
    return
  }
  const rows = await useDb().all<{ list_id: string }>(sql`SELECT list_id FROM communications_subscriptions WHERE email = ${row.email} AND account_id IS NULL AND side = ${row.side} AND state <> 'unsubscribed'`)
  for (const r of rows) await unsubscribe(unit, { listId: r.list_id, subject: subjectOf(row), reason: 'link' })
}

/** COM-07: "Email me a link to my lists": a random token that works once, for 24 hours. */
export async function sendPreferencesLink(unit: UnitView, token: string): Promise<void> {
  const row = await managedRow(token)
  const address = await addressOf(row)
  if (!address) return
  const fresh = await linkTokens.issue()
  unit.add(sql`UPDATE communications_subscriptions SET preferences_token_hash = ${fresh.hash}, preferences_expires_at = ${nowMs() + PREFERENCES_LIFE_MS}, updated_at = ${nowMs()} WHERE id = ${row.id}`)
  unit.audit({ action: 'update', record: ['communications.list', row.list_id], detail: { preferences: 'link-sent' } })
  await notifyAddress(unit, 'communications.subscription.preferences', { address, locale: row.locale, variables: { link: await siteUrl(`/mailing/preferences/${fresh.token}`) } })
}

async function preferencesRow(token: string) {
  const row = await rowWhere(sql`preferences_token_hash = ${await linkTokens.hash(token)} AND preferences_expires_at > ${nowMs()}`)
  if (!row) noLink()
  return row
}

/** S15's preferences page: the person's lists on the row's side, then the open ones they could join. */
export async function preferencesView(token: string): Promise<PreferencesView> {
  const row = await preferencesRow(token)
  const subject = subjectOf(row)
  const offered = await listsOffered(row.side, subject, row.locale)
  return { side: row.side, lists: offered.map(l => ({ listId: l.id, name: l.name, description: l.description, wording: l.wording?.text ?? null, on: l.state === 'subscribed' || l.state === 'pending' })) }
}

/** The preferences page saved: each change made, then the link stops working. */
export async function savePreferences(unit: UnitView, token: string, changes: { listId: string, on: boolean }[]): Promise<void> {
  const row = await preferencesRow(token)
  const subject = subjectOf(row)
  const source = row.account_id ? 'account' as const : 'signup' as const
  for (const c of changes) {
    if (c.on) await subscribe(unit, { listId: c.listId, subject, locale: row.locale, source, proved: true })
    else await unsubscribe(unit, { listId: c.listId, subject, reason: 'link' })
  }
  unit.add(sql`UPDATE communications_subscriptions SET preferences_token_hash = NULL, preferences_expires_at = NULL, updated_at = ${nowMs()} WHERE id = ${row.id}`)
  unit.audit({ action: 'update', record: ['communications.list', row.list_id], detail: { preferences: 'saved', changes: changes.length } })
}

/** The daily task (part 3): a pending row is deleted, with an expired record, one more window after its link ran out, so a new link can be sent meanwhile. */
export async function purgeExpired(unit: UnitView): Promise<void> {
  const at = nowMs() - await confirmWindowMs()
  const due = await useDb().all<SubscriptionRow>(sql`SELECT * FROM communications_subscriptions WHERE state = 'pending' AND confirm_expires_at <= ${at} LIMIT 80`) // not-policy: a sweep's batch, within one unit
  if (!due.length) return
  unit.insertSet(consentRecords, due.map((row) => {
    const [accountId, email] = subjectColumns(subjectOf(row))
    return { listId: row.list_id, accountId, email, side: row.side, action: 'expired', source: row.source, wordingId: null, originType: null, originId: null, actorId: null, statement: null }
  }))
  unit.add(sql`DELETE FROM communications_subscriptions WHERE state = 'pending' AND id IN (SELECT value FROM json_each(${JSON.stringify(due.map(r => r.id))}))`)
  unit.audit({ action: 'delete', record: ['core.task', 'communications.purge-expired'], detail: { expired: due.length } })
}
