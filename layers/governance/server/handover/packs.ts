// Handover packs (GV-12 to GV-14; rules H1 to H5): one per post and committee year. The outgoing
// holder writes it until the grace period after their last day; the incoming holder receives it.
import { all, can, first, refuse, today, useSetting } from '#kit'
import type { Actor } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { canonicalAccount } from '#modules/core'
import type { HandoverState } from '../../shared/governance'
import { addDays } from '../term-dates'
import { LAST_DAY } from '../terms'

const DAY = 86_400 // not-policy: seconds in a day

export interface PackRow {
  id: string
  postId: string
  postName: string
  yearFrom: string
  termId: string | null
  outgoingId: string | null
  incomingTermId: string | null
  state: HandoverState
  readyAt: number | null
  receivedAt: number | null
  receivedBy: string | null
  /** The outgoing term's last day, or the day before the year for a vacant post's pack. */
  lastDay: string
}

export const PACK = `SELECT h.id, h.post_id AS postId, p.name AS postName, h.year_from AS yearFrom, h.term_id AS termId,
    h.outgoing_account_id AS outgoingId, h.incoming_term_id AS incomingTermId, h.state, h.ready_at AS readyAt,
    h.received_at AS receivedAt, h.received_by AS receivedBy,
    coalesce((SELECT ${LAST_DAY} FROM governance_terms t LEFT JOIN governance_term_ends e ON e.term_id = t.id WHERE t.id = h.term_id),
      date(h.year_from, '-1 day')) AS lastDay
  FROM governance_handover_packs h JOIN governance_posts p ON p.id = h.post_id`

export async function graceDays(): Promise<number> {
  return Math.round(await useSetting('governance.handover.grace') as number / DAY)
}

export async function requirePack(id: string): Promise<PackRow> {
  return await first<PackRow>(`${PACK} WHERE h.id = ?`, id)
    ?? refuse('governance.handover.not-found', 'There is no such handover pack.', { status: 404 })
}

/** H5: the outgoing holder keeps the pack until the grace period after their last day. */
export async function graceEnds(pack: Pick<PackRow, 'lastDay'>): Promise<string> {
  return addDays(pack.lastDay, await graceDays())
}

async function same(actor: Actor, accountId: string | null): Promise<boolean> {
  if (!actor.accountId || !accountId) return false
  return await canonicalAccount(actor.accountId) === await canonicalAccount(accountId)
}

export async function isOutgoing(actor: Actor, pack: PackRow): Promise<boolean> {
  return await same(actor, pack.outgoingId) && await today() <= await graceEnds(pack)
}

/** H4: a term of the post that starts in the year the pack hands over into, held by this person. */
export async function incomingTermOf(actor: Actor, pack: Pick<PackRow, 'postId' | 'yearFrom'>): Promise<string | null> {
  if (actor.kind !== 'person' || !actor.accountId) return null
  const row = await first<{ id: string }>(`SELECT t.id FROM governance_terms t LEFT JOIN governance_term_ends e ON e.term_id = t.id
    WHERE t.post_id = ?1 AND t.starts_on >= ?2 AND coalesce(${LAST_DAY}, '9999-12-31') >= t.starts_on AND t.account_id IN (${accountScopeSql('?3')})
    ORDER BY t.starts_on LIMIT 1`, pack.postId, pack.yearFrom, actor.accountId)
  return row?.id ?? null
}

/** The fact governance.handing-over: an outgoing holder's pack, for one post or any, still in its grace. */
export async function handingOver(accountId: string, postId?: string): Promise<boolean> {
  const rows = await all<{ lastDay: string }>(`SELECT lastDay FROM (${PACK} WHERE h.outgoing_account_id IN (${accountScopeSql('?1')})
    AND (?2 IS NULL OR h.post_id = ?2))`, accountId, postId ?? null)
  const on = await today()
  const grace = await graceDays()
  return rows.some(r => addDays(r.lastDay, grace) >= on)
}

/** Outgoing holders still in their grace, for the fact's holders. */
export async function handingOverHolders(postId?: string): Promise<string[]> {
  const rows = await all<{ id: string, lastDay: string }>(`SELECT outgoingId AS id, lastDay FROM (${PACK} WHERE h.outgoing_account_id IS NOT NULL
    AND (?1 IS NULL OR h.post_id = ?1))`, postId ?? null)
  const on = await today()
  const grace = await graceDays()
  const ids = rows.filter(r => addDays(r.lastDay, grace) >= on).map(r => r.id)
  return [...new Set(await Promise.all(ids.map(id => canonicalAccount(id))))].sort()
}

export interface PackAccess {
  read: boolean
  /** H2: notes, added items and ticks, while open or ready. */
  write: boolean
  /** H2: ticks stay open to either holder once received. */
  tick: boolean
  ready: boolean
  receive: boolean
  manage: boolean
}

export async function packAccess(actor: Actor, pack: PackRow): Promise<PackAccess> {
  const manage = (await can(actor, 'governance.handover.manage')).allowed
  const outgoing = await isOutgoing(actor, pack)
  const incoming = !!await incomingTermOf(actor, pack)
  const writer = manage || outgoing || (await can(actor, 'governance.handover.write', ['governance.post', pack.postId])).allowed
  return {
    read: writer || incoming,
    write: writer && pack.state !== 'received',
    tick: writer || incoming,
    ready: pack.state === 'open' && (manage || outgoing),
    receive: pack.state === 'ready' && incoming,
    manage,
  }
}

export async function requireAccess(actor: Actor, pack: PackRow, need: keyof PackAccess): Promise<PackAccess> {
  const access = await packAccess(actor, pack)
  if (!access.read) refuse('core.access.denied', 'You cannot open this handover pack.', { status: 403, remedy: 'It is for the holders of the post and whoever manages handover.' })
  if (!access[need]) refuseFor(need, pack)
  return access
}

function refuseFor(need: keyof PackAccess, pack: PackRow): never {
  if (need === 'receive') {
    if (pack.state !== 'ready') refuse('governance.handover.not-ready', 'This pack is not ready to receive.', { status: 409, remedy: 'The outgoing holder marks it ready first.' })
    refuse('governance.handover.not-incoming', `Only the incoming ${pack.postName} can receive this pack.`, { status: 403 })
  }
  if (need === 'ready' && pack.state !== 'open') refuse('governance.handover.not-open', 'This pack has already been marked ready.', { status: 409 })
  if (pack.state === 'received') refuse('governance.handover.received', 'This pack has been received, so it can no longer be changed.', { status: 409, remedy: 'Items can still be ticked.' })
  refuse('core.access.denied', 'You cannot change this handover pack.', { status: 403 })
}

/** Ready and received packs a person takes over: Your posts links them, for an incoming holder with no console. */
export async function incomingPacks(actor: Actor): Promise<Pick<PackRow, 'id' | 'postName' | 'state'>[]> {
  if (actor.kind !== 'person' || !actor.accountId) return []
  const rows = await all<PackRow>(`${PACK} WHERE h.state IN ('ready', 'received') AND EXISTS (SELECT 1 FROM governance_terms t
      WHERE t.post_id = h.post_id AND t.starts_on >= h.year_from AND t.account_id IN (${accountScopeSql('?1')}))
    ORDER BY h.state = 'received', h.year_from DESC LIMIT 20`, actor.accountId) // not-policy: a short list on Your posts
  const incoming = await Promise.all(rows.map(r => incomingTermOf(actor, r)))
  return rows.filter((_, i) => incoming[i]).map(r => ({ id: r.id, postName: r.postName, state: r.state }))
}

/** Packs a person may open: every pack for a manager, else their own as outgoing or incoming holder. */
export async function packsFor(actor: Actor): Promise<PackRow[]> {
  const manage = (await can(actor, 'governance.handover.manage')).allowed
  if (manage) return all<PackRow>(`${PACK} ORDER BY h.state = 'received', h.year_from DESC, p.sort_order LIMIT 200`) // not-policy: a page of packs
  if (actor.kind !== 'person' || !actor.accountId) return []
  const rows = await all<PackRow>(`${PACK} WHERE h.outgoing_account_id IN (${accountScopeSql('?1')}) OR EXISTS (SELECT 1 FROM governance_terms t
      WHERE t.post_id = h.post_id AND t.starts_on >= h.year_from AND t.account_id IN (${accountScopeSql('?1')}))
    ORDER BY h.state = 'received', h.year_from DESC LIMIT 50`, actor.accountId) // not-policy: a page of packs
  const open = await Promise.all(rows.map(async r => (await packAccess(actor, r)).read))
  return rows.filter((_, i) => open[i])
}
