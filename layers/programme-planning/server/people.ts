// An entry's people (spec part 2, N2 and W7): contacts told about its slots unless they opted out, and
// members who only count for "in two places". Rows a merge set aside are never read.
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { all, first, notSetAside, nowMs, recordMergeItems, refuse } from '#kit'
import type { MergeRef, UnitView } from '#kit'
import { accountScopeSql, notSetAsideSql } from '#kit/accounts'
import { PERSON_ROLES } from '../shared/plans'
import type { PersonRole } from '../shared/plans'

const PEOPLE_MAX = 20 // not-policy: the dialogue's bound
export const peopleInput = z.object({ people: z.array(z.object({ accountId: z.string(), role: z.enum(PERSON_ROLES), told: z.boolean() })).max(PEOPLE_MAX) })

export interface EntryPerson { accountId: string, name: string | null, role: PersonRole, told: boolean }
const TABLE = 'programme_planning_entry_people'
/** The condition, as text for a statement written as text, that a row of the table aliased `alias` is in use. */
export const inUse = (alias: string) => notSetAsideSql(TABLE, `${alias}.rowid`)

/** PP-07: whether the account, or one merged into it, is among the entry's people. */
export async function onEntry(entryId: string, accountId: string): Promise<boolean> {
  return !!await first(`SELECT 1 FROM ${TABLE} ep WHERE ep.entry_id = ?1 AND ep.account_id IN (${accountScopeSql('?2')}) AND ${inUse('ep')}`, entryId, accountId)
}

export async function peopleOf(entryId: string): Promise<EntryPerson[]> {
  const rows = await all<{ accountId: string, name: string | null, role: PersonRole, told: number }>(`SELECT ep.account_id AS accountId, a.name, ep.role, ep.told
    FROM ${TABLE} ep JOIN core_accounts a ON a.id = ep.account_id WHERE ep.entry_id = ? AND ${inUse('ep')} ORDER BY ep.role, lower(a.name), ep.account_id`, entryId)
  return rows.map(r => ({ ...r, told: !!r.told }))
}

/** The entry's people replaced by the list given, each account once. */
export async function setPeople(unit: UnitView, entryId: string, input: z.infer<typeof peopleInput>): Promise<void> {
  const ids = [...new Set(input.people.map(p => p.accountId))]
  if (ids.length !== input.people.length) refuse('programme-planning.people.twice', 'Each person can be on an entry once.', { status: 422 })
  const missing = await all<{ id: string }>('SELECT value AS id FROM json_each(?) WHERE value NOT IN (SELECT id FROM core_accounts WHERE anonymised_at IS NULL)', JSON.stringify(ids))
  if (missing.length) refuse('core.not-found', 'Somebody chosen no longer has an account.', { status: 404, remedy: 'Choose them again.' })
  const at = nowMs()
  unit.add(sql`DELETE FROM programme_planning_entry_people WHERE entry_id = ${entryId} AND ${notSetAside(TABLE, `${TABLE}.rowid`)}`)
  if (input.people.length) unit.add(sql`INSERT INTO programme_planning_entry_people (entry_id, account_id, role, told, created_at, updated_at)
    SELECT ${entryId}, json_extract(value, '$.accountId'), json_extract(value, '$.role'), json_extract(value, '$.told'), ${at}, ${at} FROM json_each(${JSON.stringify(input.people)}) WHERE true
    ON CONFLICT (entry_id, account_id) DO UPDATE SET role = excluded.role, told = excluded.told, updated_at = excluded.updated_at`)
  unit.audit({ action: 'update', record: ['programme-planning.entry', entryId], detail: { people: input.people.length } })
}

/** Of two rows one person holds on an entry after a merge, the contact over the member, then the told, then the older, stays. */
const rank = (a: string) => `(CASE ${a}.role WHEN 'contact' THEN 4 ELSE 2 END + ${a}.told)` // not-policy: an order, not a quantity

export function settlePeople(unit: UnitView, ref: MergeRef): undefined {
  const two = sql`${ref.survivorId}, ${ref.mergedAccountId}`
  const t = sql.raw(TABLE)
  const beats = sql.raw(`(${rank('w')} > ${rank(TABLE)} OR (${rank('w')} = ${rank(TABLE)} AND w.rowid < ${TABLE}.rowid))`)
  const losers = sql`${t}.account_id IN (${two}) AND ${notSetAside(TABLE, `${TABLE}.rowid`)} AND EXISTS ( -- exact-account: a merge sets the two accounts against each other
    SELECT 1 FROM ${t} w WHERE w.entry_id = ${t}.entry_id AND w.account_id IN (${two}) AND w.account_id <> ${t}.account_id -- exact-account: the other of the two
      AND ${notSetAside(TABLE, 'w.rowid')} AND ${beats})`
  for (const account of [ref.mergedAccountId, ref.survivorId])
    recordMergeItems(unit, { mergeId: ref.mergeId, table: TABLE, column: 'account_id', mergedAccountId: account, action: 'set-aside', where: losers })
  return undefined
}
