// S12 and S13, COM-06: a signed-in person's own lists in My account. Each side shows only its own
// lists, so an audience-only account never learns members' lists exist; rows joined signed out with
// an address now verified on the account are shown and can be left.
import { sql } from 'drizzle-orm'
import { inAccountScope, refuse, useDb, type Actor, type UnitView } from '#kit'
import { isMember } from '#modules/core'
import type { Side } from '../shared/codes'
import type { MyAddressLine, MyListLine, MyListsView } from '../shared/views'
import { listById, type ListRow } from './lists'
import { listsOffered, subscribe, unsubscribe } from './subscriptions'

type Person = Actor & { kind: 'person', accountId: string }

function personOf(actor: Actor): Person {
  if (actor.kind !== 'person' || !actor.accountId) refuse('communications.mine.signed-out', 'Sign in to see your mailing lists.', { status: 401 })
  return actor as Person
}

async function sidesOf(actor: Person): Promise<Side[]> {
  return await isMember(actor) ? ['audience', 'members'] : ['audience']
}

/** Addresses verified on the account, found through the account scope, for rows joined signed out. */
async function verifiedAddresses(accountId: string): Promise<string[]> {
  const rows = await useDb().all<{ address: string }>(sql`SELECT lower(address) AS address FROM core_account_emails WHERE ${inAccountScope('account_id', accountId)} AND verified_at IS NOT NULL`)
  return rows.map(r => r.address)
}

/** Lists the account is on that it could not join itself (staff-only), so they can still be left. */
async function joinedElsewhere(side: Side, accountId: string): Promise<MyListLine[]> {
  const rows = await useDb().all<ListRow & { sub_state: MyListLine['state'] }>(sql`SELECT l.*, s.state AS sub_state FROM communications_lists l
    JOIN communications_subscriptions s ON s.list_id = l.id AND s.set_aside_merge_id IS NULL AND ${inAccountScope('s.account_id', accountId)}
    WHERE l.side = ${side} AND l.join_mode = 'staff-only' AND s.state <> 'unsubscribed' ORDER BY l.name`)
  return rows.map(l => ({ listId: l.id, name: l.name, description: l.description, wording: null, state: l.sub_state, canJoin: false }))
}

async function byAddress(side: Side, addresses: string[]): Promise<MyAddressLine[]> {
  if (!addresses.length) return []
  return useDb().all<MyAddressLine>(sql`SELECT s.id AS subscriptionId, l.id AS listId, l.name AS name, s.email AS address FROM communications_subscriptions s
    JOIN communications_lists l ON l.id = s.list_id
    WHERE s.account_id IS NULL AND s.side = ${side} AND s.state <> 'unsubscribed' AND s.email IN (SELECT value FROM json_each(${JSON.stringify(addresses)})) ORDER BY l.name`)
}

export async function myLists(actor: Actor, locale: string): Promise<MyListsView> {
  const person = personOf(actor)
  const addresses = await verifiedAddresses(person.accountId)
  const sides = []
  for (const side of await sidesOf(person)) {
    const open = (await listsOffered(side, { accountId: person.accountId }, locale))
      .map(l => ({ listId: l.id, name: l.name, description: l.description, wording: l.wording?.text ?? null, state: l.state, canJoin: true }))
    sides.push({ side, lists: [...open, ...await joinedElsewhere(side, person.accountId)], addresses: await byAddress(side, addresses) })
  }
  return { sides }
}

/** A switch on S12 or S13: joining needs no email, since the account's own address is proved. */
export async function setMine(unit: UnitView, actor: Actor, change: { listId: string, on: boolean, locale: string }): Promise<void> {
  const { listId, on, locale } = change
  const person = personOf(actor)
  const list = await listById(listId)
  if (!(await sidesOf(person)).includes(list.side)) refuse('communications.list.not-found', 'There is no such list.', { status: 404 })
  if (on) await subscribe(unit, { listId, subject: { accountId: person.accountId }, locale, source: 'account' })
  else await unsubscribe(unit, { listId, subject: { accountId: person.accountId }, reason: 'account' })
}

/** Leaving a list joined signed out with an address now verified on this account. */
export async function leaveByAddress(unit: UnitView, actor: Actor, subscriptionId: string): Promise<void> {
  const person = personOf(actor)
  const addresses = await verifiedAddresses(person.accountId)
  const row = (await useDb().all<{ list_id: string, email: string }>(sql`SELECT list_id, email FROM communications_subscriptions
    WHERE id = ${subscriptionId} AND account_id IS NULL AND email IN (SELECT value FROM json_each(${JSON.stringify(addresses)}))`))[0]
  if (!row) refuse('communications.subscriber.not-found', 'There is no such subscription.', { status: 404 })
  await unsubscribe(unit, { listId: row.list_id, subject: { email: row.email }, reason: 'account' })
}
