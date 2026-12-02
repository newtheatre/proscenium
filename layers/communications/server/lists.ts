// Lists and their consent wordings (COM-01, COM-02): a list is made on one side with a join mode;
// its side and basis lock once anyone is on it; a wording is a new version, never an edit.
import { sql } from 'drizzle-orm'
import { newId, nowMs, refuse, useDb, type UnitView } from '#kit'
import type { ListChangeInput, ListInput } from './inputs'
import type { Basis, JoinMode, Side } from '../shared/codes'
import { audienceSource, checkParams } from './sources'

export interface ListRow {
  id: string
  key: string
  name: string
  description: string | null
  side: Side
  join_mode: JoinMode
  source_key: string | null
  source_params: string | null
  basis: Basis
  double_opt_in: number | null
  offer_at_signup: number
  offer_at_checkout: number
  state: 'active' | 'archived'
}

/** Part 2's guard, said before the database says it: an open audience list is always consent-based. */
function checkBasis(side: Side, joinMode: JoinMode, basis: Basis): void {
  if (basis !== 'consent' && side === 'audience' && joinMode !== 'automatic')
    refuse('communications.list.basis', 'A list the audience joins themselves needs their consent.', { status: 422 })
}

async function checkSource(input: ListInput): Promise<string | null> {
  if (input.joinMode !== 'automatic') {
    if (input.sourceKey) refuse('communications.list.source', 'Only an automatic list takes its people from a source.', { status: 422 })
    return null
  }
  if (!input.sourceKey) refuse('communications.list.source', 'An automatic list needs a source.', { status: 422 })
  const source = await audienceSource(input.sourceKey)
  if (source.side !== input.side) refuse('communications.list.source', 'That source chooses people on the other side.', { status: 422 })
  return JSON.stringify(checkParams(source, input.sourceParams ?? {}))
}

export async function listById(id: string): Promise<ListRow> {
  const row = (await useDb().all<ListRow>(sql`SELECT * FROM communications_lists WHERE id = ${id}`))[0]
  if (!row) refuse('core.not-found', 'There is no such list.', { status: 404 })
  return row
}

/** COM-01: a new list. A key is never reused, even after archiving. */
export async function createList(unit: UnitView, input: ListInput): Promise<string> {
  checkBasis(input.side, input.joinMode, input.basis)
  const params = await checkSource(input)
  const id = newId('cml')
  unit.add(sql`INSERT INTO communications_lists (id, key, name, description, side, join_mode, source_key, source_params, basis, double_opt_in, offer_at_signup, state, created_at, updated_at)
    VALUES (${id}, ${input.key}, ${input.name}, ${input.description}, ${input.side}, ${input.joinMode}, ${input.sourceKey}, ${params}, ${input.basis}, ${input.doubleOptIn}, ${input.offerAtSignup ? 1 : 0}, 'active', ${nowMs()}, ${nowMs()}) ON CONFLICT DO NOTHING`) // not-policy: booleans as SQLite stores them
    .expect(1, { code: 'communications.list.key-taken', reason: 'Another list already has that key.', remedy: 'A key is never reused, even once its list is archived.' })
  unit.audit({ action: 'create', record: ['communications.list', id], detail: { key: input.key, side: input.side, joinMode: input.joinMode, basis: input.basis } })
  return id
}

const anyone = (listId: string) => sql`EXISTS (SELECT 1 FROM communications_subscriptions WHERE list_id = ${listId})`

/** Whether anyone has ever been on the list, which locks its side and basis. */
export async function hasAnyone(listId: string): Promise<boolean> {
  return !!(await useDb().all<{ x: number }>(sql`SELECT ${anyone(listId)} AS x`))[0]?.x
}

/** COM-01: name, description and offers change freely; side and basis only while nobody is on the list. */
export async function changeList(unit: UnitView, id: string, input: ListChangeInput): Promise<void> {
  const row = await listById(id)
  const side = input.side ?? row.side
  const basis = input.basis ?? row.basis
  checkBasis(side, row.join_mode, basis)
  const locking = side !== row.side || basis !== row.basis
  const at = nowMs()
  unit.add(sql`UPDATE communications_lists SET name = ${input.name}, description = ${input.description}, double_opt_in = ${input.doubleOptIn}, offer_at_signup = ${input.offerAtSignup ? 1 : 0},
    side = ${side}, basis = ${basis}, updated_at = ${at} WHERE id = ${id}${locking ? sql` AND NOT ${anyone(id)}` : sql``}`)
    .expect(1, { code: 'communications.list.locked', reason: 'Who a list is for and why people are on it cannot change once anyone has joined.' })
  unit.audit({ action: 'update', record: ['communications.list', id], detail: { fields: Object.keys(input) } })
}

/** COM-01: archiving stops sign-up and new mailings; the list and everyone's history stay. */
export function archiveList(unit: UnitView, id: string): void {
  unit.add(sql`UPDATE communications_lists SET state = 'archived', updated_at = ${nowMs()} WHERE id = ${id} AND state = 'active'`)
    .expect(1, { code: 'communications.list.not-active', reason: 'This list is already archived.' })
  unit.audit({ action: 'state', record: ['communications.list', id], detail: { state: 'archived' } })
}

/** COM-01: an archived list taken back into use, as it was; also the archive toast's Undo. */
export function unarchiveList(unit: UnitView, id: string): void {
  unit.add(sql`UPDATE communications_lists SET state = 'active', updated_at = ${nowMs()} WHERE id = ${id} AND state = 'archived'`)
    .expect(1, { code: 'communications.list.not-archived', reason: 'This list is not archived.' })
  unit.audit({ action: 'state', record: ['communications.list', id], detail: { state: 'active' } })
}

export interface WordingRow { id: string, list_id: string, locale: string, version: number, text: string, created_at: number }

/** COM-02: a new version of the wording for a list and locale, worked out inside the statement. */
export async function publishWording(unit: UnitView, listId: string, input: { locale: string, text: string }, actorId: string | null): Promise<string> {
  await listById(listId)
  const id = newId('cwd')
  unit.add(sql`INSERT INTO communications_consent_wordings (id, list_id, locale, version, text, published_by, created_at)
    SELECT ${id}, ${listId}, ${input.locale}, coalesce(max(version), 0) + 1, ${input.text}, ${actorId}, ${nowMs()} FROM communications_consent_wordings WHERE list_id = ${listId} AND locale = ${input.locale}`)
  unit.audit({ action: 'create', record: ['communications.list', listId], detail: { wording: id, locale: input.locale } })
  return id
}

/** The wording shown now: the newest version for the list and locale. */
export async function currentWording(listId: string, locale: string): Promise<WordingRow | undefined> {
  return (await useDb().all<WordingRow>(sql`SELECT * FROM communications_consent_wordings WHERE list_id = ${listId} AND locale = ${locale} ORDER BY version DESC LIMIT 1`))[0]
}

export async function wordingsOf(listId: string): Promise<WordingRow[]> {
  return useDb().all<WordingRow>(sql`SELECT * FROM communications_consent_wordings WHERE list_id = ${listId} ORDER BY locale, version DESC`)
}

export interface ListOut { id: string, key: string, name: string, description: string | null, side: Side, joinMode: JoinMode, basis: Basis, state: 'active' | 'archived', counts: { pending: number, subscribed: number, unsubscribed: number } }

const COUNTS = sql`(SELECT count(*) FROM communications_subscriptions s WHERE s.list_id = l.id AND s.state = 'pending' AND s.set_aside_merge_id IS NULL) AS pending,
      (SELECT count(*) FROM communications_subscriptions s WHERE s.list_id = l.id AND s.state = 'subscribed' AND s.set_aside_merge_id IS NULL) AS subscribed,
      (SELECT count(*) FROM communications_subscriptions s WHERE s.list_id = l.id AND s.state = 'unsubscribed' AND s.set_aside_merge_id IS NULL) AS unsubscribed`

type Counted = ListRow & { pending: number, subscribed: number, unsubscribed: number }
const out = (r: Counted): ListOut => ({ id: r.id, key: r.key, name: r.name, description: r.description, side: r.side, joinMode: r.join_mode, basis: r.basis, state: r.state, counts: { pending: r.pending, subscribed: r.subscribed, unsubscribed: r.unsubscribed } })

/** S6: every list with its counts by state; set-aside rows count for nobody. */
export async function listsWithCounts(): Promise<ListOut[]> {
  return (await useDb().all<Counted>(sql`SELECT l.*, ${COUNTS} FROM communications_lists l ORDER BY l.state, l.name`)).map(out)
}

/** S7: one list with its counts. */
export async function listWithCounts(id: string): Promise<ListOut & { sourceKey: string | null, doubleOptIn: boolean | null, offerAtSignup: boolean }> {
  const row = (await useDb().all<Counted>(sql`SELECT l.*, ${COUNTS} FROM communications_lists l WHERE l.id = ${id}`))[0]
  if (!row) refuse('core.not-found', 'There is no such list.', { status: 404 })
  return { ...out(row), sourceKey: row.source_key, doubleOptIn: row.double_opt_in === null ? null : row.double_opt_in === 1, offerAtSignup: row.offer_at_signup === 1 }
}
