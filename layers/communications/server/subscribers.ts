// S8 Subscribers (COM-10, COM-11, COM-26): who is on a list, adding or removing one person by hand,
// and the export for the theatre's own newsletter tool. Account rows are searched through identity's
// findAccounts; rows joined signed out only by their whole address.
import { and, count, eq, isNull, or, sql } from 'drizzle-orm'
import { readListQuery, searchWords, useDb, type Actor, type UnitView } from '#kit'
import { accountLabels, addressesFor, findAccounts } from '#modules/core'
import { subscriptions } from './db/schema'
import source from './lists/subscribers'
import { subscribersList } from '../shared/lists'
import type { SubscriberRow } from '../shared/views'
import { listById } from './lists'
import { manageLink } from './links'
import { subscribe, unsubscribe } from './subscriptions'

/** The most rows one export holds. */
export const EXPORT_LIMIT = 5_000 // not-policy: a bound on one export, each row signs a manage link

type Query = Record<string, string | string[] | undefined>

export async function readSubscribers(listId: string, query: Query, actor: Actor, unit: UnitView) {
  await listById(listId)
  const typed = ((Array.isArray(query.q) ? query.q[0] : query.q) ?? '').trim()
  const read = await readListQuery({ ...query, q: undefined }, source)
  const { words, ignoredWords, searchTooShort } = searchWords(typed)
  const byPerson = words.length ? sql`${subscriptions.accountId} IN (${await findAccounts(unit, actor, typed, subscribersList.id)})` : undefined
  const byAddress = typed.includes('@') ? and(isNull(subscriptions.accountId), eq(subscriptions.email, typed.toLowerCase())) : undefined
  const where = and(read.where(), eq(subscriptions.listId, listId), isNull(subscriptions.setAsideMergeId), typed ? (or(byPerson, byAddress) ?? sql`0`) : undefined)

  const db = useDb()
  const found = await db.select({ id: subscriptions.id, accountId: subscriptions.accountId, email: subscriptions.email, state: subscriptions.state, source: subscriptions.source, since: subscriptions.updatedAt })
    .from(subscriptions).where(where).orderBy(...read.orderBy()).limit(read.limit).offset(read.offset)
  const [{ n: total }] = await db.select({ n: count() }).from(subscriptions).where(where) as [{ n: number }]
  const names = await accountLabels(found.flatMap(r => r.accountId ? [r.accountId] : []))
  const rows: SubscriberRow[] = found.map(r => ({ id: r.id, accountId: r.accountId, name: r.accountId ? names[r.accountId] ?? '' : r.email ?? '', byAddress: !r.accountId, state: r.state, source: r.source, since: r.since }))
  unit.audit({ action: 'read', record: ['communications.list', listId], detail: { rows: rows.length } })
  return { rows, total, dropped: read.dropped, ignoredWords, searchTooShort }
}

/** COM-10: one account added by hand, with how consent was given where the list asks for it. */
export async function addByStaff(unit: UnitView, actor: Actor, input: { listId: string, accountId: string, statement: string | null }) {
  const list = await listById(input.listId)
  return subscribe(unit, { listId: list.id, subject: { accountId: input.accountId }, locale: 'en-GB', source: 'staff', staffId: actor.kind === 'person' ? actor.accountId ?? null : null, statement: input.statement })
}

/** COM-10: removing is always allowed, harmless to repeat. */
export async function removeByStaff(unit: UnitView, actor: Actor, listId: string, subscriptionId: string): Promise<void> {
  const row = (await useDb().select({ accountId: subscriptions.accountId, email: subscriptions.email }).from(subscriptions)
    .where(and(eq(subscriptions.id, subscriptionId), eq(subscriptions.listId, listId), isNull(subscriptions.setAsideMergeId))))[0]
  if (!row) return
  const subject = row.accountId ? { accountId: row.accountId } : { email: row.email! }
  await unsubscribe(unit, { listId, subject, reason: 'staff', actorId: actor.kind === 'person' ? actor.accountId ?? null : null })
}

export interface ExportRow { address: string, source: string, since: number, wordingVersion: number | null, manage: string }

/**
 * COM-26: one row for each subscribed person and no other, with the address mail goes to, how they
 * joined, since when, the wording version they agreed to and a fresh manage link.
 */
export async function exportSubscribers(listId: string): Promise<ExportRow[]> {
  const list = await listById(listId)
  const rows = await useDb().all<{ id: string, account_id: string | null, email: string | null, source: string, since: number, version: number | null }>(sql`
    SELECT s.id, s.account_id, s.email, s.source, coalesce(s.subscribed_at, s.updated_at) AS since,
      (SELECT w.version FROM communications_consent_records r JOIN communications_consent_wordings w ON w.id = r.wording_id
        WHERE r.list_id = s.list_id AND (r.account_id = s.account_id OR (s.account_id IS NULL AND r.email = s.email)) AND r.action IN ('granted', 'requested')
        ORDER BY r.created_at DESC LIMIT 1) AS version
    FROM communications_subscriptions s
    WHERE s.list_id = ${list.id} AND s.state = 'subscribed' AND s.set_aside_merge_id IS NULL ORDER BY s.id LIMIT ${EXPORT_LIMIT}`) // exact-account: a row's own records, matched by its account
  const addresses = await addressesFor(rows.flatMap(r => r.account_id ? [r.account_id] : []), list.side)
  const out: ExportRow[] = []
  for (const r of rows) {
    const address = r.email ?? (r.account_id ? addresses.get(r.account_id) : null)
    if (!address) continue
    out.push({ address, source: r.source, since: r.since, wordingVersion: r.version, manage: await manageLink(r.id) })
  }
  return out
}
