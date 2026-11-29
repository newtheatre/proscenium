// Writing a pack (H2 to H4). Every change carries its predicate on the statement: notes and added
// items only while the pack is not received, ready only from open, received only from ready.
import { z } from 'zod'
import { first, newId, nowMs } from '#kit'
import type { Actor, UnitView } from '#kit'
import { notify } from '#modules/core'
import { HANDOVER_LIMITS } from '../../shared/governance'
import { freezeSections } from './sections'
import type { PackRow } from './packs'

export const noteInput = z.object({
  heading: z.string().trim().min(1).max(HANDOVER_LIMITS.heading),
  body: z.string().trim().min(1).max(HANDOVER_LIMITS.note),
})
export const itemInput = z.object({ text: z.string().trim().min(1).max(HANDOVER_LIMITS.item) })
export const tickInput = z.object({ done: z.boolean() })

const NOT_RECEIVED = 'EXISTS (SELECT 1 FROM governance_handover_packs WHERE id = ?1 AND state != \'received\')'
const CLOSED = { code: 'governance.handover.received', reason: 'This pack has been received, so it can no longer be changed.', remedy: 'Items can still be ticked.' }

export function addNote(unit: UnitView, actor: Actor, pack: PackRow, input: z.infer<typeof noteInput>): string {
  const id = newId('gvn')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO governance_handover_notes (id, pack_id, heading, body, author_id, sort_order, created_at, updated_at)
      SELECT ?2, ?1, ?3, ?4, ?5, coalesce((SELECT max(sort_order) + 1 FROM governance_handover_notes WHERE pack_id = ?1), 0), ?6, ?6
      WHERE ${NOT_RECEIVED} AND (SELECT count(*) FROM governance_handover_notes WHERE pack_id = ?1) < ?7`,
    params: [pack.id, id, input.heading, input.body, actor.accountId, at, HANDOVER_LIMITS.notes],
  }).expect(1, CLOSED)
  unit.audit({ action: 'create', record: ['governance.handover-pack', pack.id], detail: { note: id } })
  return id
}

export function changeNote(unit: UnitView, pack: PackRow, noteId: string, input: z.infer<typeof noteInput>): void {
  unit.add({
    sql: `UPDATE governance_handover_notes SET heading = ?3, body = ?4, updated_at = ?5 WHERE id = ?2 AND pack_id = ?1 AND ${NOT_RECEIVED}`,
    params: [pack.id, noteId, input.heading, input.body, nowMs()],
  }).expect(1, { ...CLOSED, code: 'governance.handover.note-gone', reason: 'This note has gone, or the pack has been received.' })
  unit.audit({ action: 'update', record: ['governance.handover-pack', pack.id], detail: { note: noteId } })
}

export function removeNote(unit: UnitView, pack: PackRow, noteId: string): void {
  unit.add({ sql: `DELETE FROM governance_handover_notes WHERE id = ?2 AND pack_id = ?1 AND ${NOT_RECEIVED}`, params: [pack.id, noteId] })
    .expect(1, { ...CLOSED, code: 'governance.handover.note-gone', reason: 'This note has gone, or the pack has been received.' })
  unit.audit({ action: 'delete', record: ['governance.handover-pack', pack.id], detail: { note: noteId } })
}

export function addItem(unit: UnitView, pack: PackRow, input: z.infer<typeof itemInput>): string {
  const id = newId('gvi')
  unit.add({
    sql: `INSERT INTO governance_handover_items (id, pack_id, text, sort_order, created_at)
      SELECT ?2, ?1, ?3, coalesce((SELECT max(sort_order) + 1 FROM governance_handover_items WHERE pack_id = ?1), 0), ?4
      WHERE ${NOT_RECEIVED} AND (SELECT count(*) FROM governance_handover_items WHERE pack_id = ?1) < ?5`,
    params: [pack.id, id, input.text, nowMs(), HANDOVER_LIMITS.items],
  }).expect(1, CLOSED)
  unit.audit({ action: 'create', record: ['governance.handover-pack', pack.id], detail: { item: id } })
  return id
}

/** H2: either holder may still tick once the pack is received. */
export function tickItem(unit: UnitView, actor: Actor, pack: PackRow, { itemId, done }: { itemId: string, done: boolean }): void {
  const at = nowMs()
  unit.add({
    sql: `UPDATE governance_handover_items SET done_at = CASE WHEN ?3 THEN coalesce(done_at, ?4) END, done_by = CASE WHEN ?3 THEN coalesce(done_by, ?5) END
      WHERE id = ?2 AND pack_id = ?1`,
    params: [pack.id, itemId, done ? 1 : 0, at, actor.accountId ?? null],
  }).expect(1, { code: 'governance.handover.item-gone', reason: 'There is no such item in this pack.' })
  unit.audit({ action: 'update', record: ['governance.handover-pack', pack.id], detail: { item: itemId, done } })
}

async function incomingHolder(pack: PackRow): Promise<string | null> {
  const row = await first<{ id: string }>(`SELECT t.account_id AS id FROM governance_terms t WHERE (t.id = ?1) OR (?1 IS NULL AND t.post_id = ?2 AND t.starts_on >= ?3)
    ORDER BY t.starts_on LIMIT 1`, pack.incomingTermId, pack.postId, pack.yearFrom)
  return row?.id ?? null
}

/** H3: open to ready, with the sections frozen; the incoming holder is told if one is recorded. */
export async function markReady(unit: UnitView, pack: PackRow): Promise<void> {
  const at = nowMs()
  unit.add({ sql: 'UPDATE governance_handover_packs SET state = \'ready\', ready_at = ?, updated_at = ? WHERE id = ? AND state = \'open\'', params: [at, at, pack.id] })
    .expect(1, { code: 'governance.handover.not-open', reason: 'This pack has already been marked ready.' })
  await freezeSections(unit, pack)
  unit.audit({ action: 'state', record: ['governance.handover-pack', pack.id], detail: { to: 'ready' } })
  unit.announce('governance.handover.ready', { packId: pack.id, postId: pack.postId }, { record: ['governance.handover-pack', pack.id] })
  const incoming = await incomingHolder(pack)
  if (incoming) await tellIncoming(unit, pack, incoming)
}

export async function tellIncoming(unit: UnitView, pack: Pick<PackRow, 'id' | 'postName'>, accountId: string): Promise<void> {
  await notify(unit, 'governance.handover-ready', { to: accountId, variables: { post: pack.postName, pack: pack.id }, dedupeKey: `handover-ready:${pack.id}:${accountId}`, subject: ['governance.handover-pack', pack.id] })
}

/** H4: ready to received, by the holder of the incoming term; the outgoing holder is told. */
export async function receivePack(unit: UnitView, actor: Actor, pack: PackRow, incomingTermId: string): Promise<void> {
  const at = nowMs()
  unit.add({
    sql: `UPDATE governance_handover_packs SET state = 'received', received_at = ?, received_by = ?, incoming_term_id = coalesce(incoming_term_id, ?), updated_at = ?
      WHERE id = ? AND state = 'ready'`,
    params: [at, actor.accountId, incomingTermId, at, pack.id],
  }).expect(1, { code: 'governance.handover.not-ready', reason: 'This pack is not ready to receive.' })
  unit.audit({ action: 'state', record: ['governance.handover-pack', pack.id], detail: { to: 'received' } })
  unit.announce('governance.handover.received', { packId: pack.id, postId: pack.postId }, { record: ['governance.handover-pack', pack.id] })
  if (pack.outgoingId)
    await notify(unit, 'governance.handover-received', { to: pack.outgoingId, variables: { post: pack.postName, pack: pack.id }, dedupeKey: `handover-received:${pack.id}`, subject: ['governance.handover-pack', pack.id] })
}
