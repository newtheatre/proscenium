// Files in a handover pack (part 5, the slot governance.handover-pack / attachments). Like notes (H2),
// they are added and removed only while the pack is not received; the guard sits on its own statement.
import { all, nowMs, refuse, type UnitView } from '#kit'
import { attachFile, detachFile, fileUrl } from '#modules/core'
import { HANDOVER_LIMITS } from '../../shared/governance'
import type { PackRow } from './packs'

export const ATTACHMENT_SLOT = 'governance.handover-attachment'
const OWNER = 'governance.handover-pack'
const CLOSED = { code: 'governance.handover.received', reason: 'This pack has been received, so it can no longer be changed.', remedy: 'Items can still be ticked.' }

export interface PackAttachment { id: string, name: string | null, url: string, mediaType: string, byteSize: number }

export async function attachmentsOf(packId: string): Promise<PackAttachment[]> {
  const rows = await all<{ id: string, name: string | null, mediaType: string, byteSize: number }>(
    `SELECT id, coalesce(title, original_name) AS name, media_type AS mediaType, byte_size AS byteSize FROM core_files
      WHERE owner_type = ? AND owner_id = ? AND slot = ? AND state = 'ready' AND attached_at IS NOT NULL ORDER BY attached_at, id`,
    OWNER, packId, ATTACHMENT_SLOT,
  )
  return rows.map(r => ({ ...r, url: fileUrl(r.id) }))
}

/** Holds the pack open for this change: refused once received, and with the room left (`spare` more files). */
function guard(unit: UnitView, pack: PackRow, spare: number): void {
  unit.add({
    sql: `UPDATE governance_handover_packs SET updated_at = ?2 WHERE id = ?1 AND state != 'received'
      AND (SELECT count(*) FROM core_files WHERE owner_type = ?3 AND owner_id = ?1 AND slot = ?4 AND state = 'ready' AND attached_at IS NOT NULL) <= ?5`,
    params: [pack.id, nowMs(), OWNER, ATTACHMENT_SLOT, spare],
  }).expect(1, pack.state === 'received' ? CLOSED : { code: 'governance.handover.attachments-full', reason: `A pack holds at most ${HANDOVER_LIMITS.attachments} files.`, remedy: 'Remove one first.' })
}

export async function addAttachment(unit: UnitView, pack: PackRow, fileId: string): Promise<void> {
  guard(unit, pack, HANDOVER_LIMITS.attachments - 1)
  await attachFile(unit, fileId, { slot: ATTACHMENT_SLOT, ownerType: OWNER, ownerId: pack.id })
  unit.audit({ action: 'update', record: ['governance.handover-pack', pack.id], detail: { attached: fileId } })
}

export async function removeAttachment(unit: UnitView, pack: PackRow, fileId: string): Promise<void> {
  if (!(await attachmentsOf(pack.id)).some(a => a.id === fileId)) refuse('governance.handover.attachment-gone', 'There is no such file in this pack.', { status: 404 })
  guard(unit, pack, HANDOVER_LIMITS.attachments)
  await detachFile(unit, fileId)
  unit.audit({ action: 'update', record: ['governance.handover-pack', pack.id], detail: { removed: fileId } })
}
