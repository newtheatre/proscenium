// TR-15 (privacy): the person's evidence files in their data download, and deleted at erasure with
// no restore period, including one uploaded under a new evidence id but never sent.
import { all, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { discardFiles, storedFileBytes } from '#modules/core'
import { EVIDENCE_OWNER, EVIDENCE_SLOT } from './evidence'

const EXTENSIONS: Record<string, string> = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }

/** One part per evidence file the person sent that is still held, under evidence/ in Training's folder. */
export async function exportEvidenceFiles(subject: { accountId: string }): Promise<{ path: string, title: string, bytes: Uint8Array }[]> {
  const files = await all<{ id: string, evidenceId: string, mediaType: string, course: string }>(`SELECT f.id, e.id AS evidenceId, f.media_type AS mediaType, c.title AS course
    FROM core_files f JOIN training_evidence e ON e.id = f.owner_id JOIN training_courses c ON c.id = e.course_id
    WHERE f.owner_type = ?2 AND f.slot = ?3 AND f.state = 'ready' AND e.account_id IN (${accountScopeSql('?1')}) ORDER BY f.created_at, f.id`, subject.accountId, EVIDENCE_OWNER, EVIDENCE_SLOT)
  const parts = []
  for (const file of files) {
    const bytes = await storedFileBytes(file.id, { type: EVIDENCE_OWNER, id: file.evidenceId })
    if (bytes) parts.push({ path: `evidence/${file.evidenceId}.${EXTENSIONS[file.mediaType] ?? 'bin'}`, title: `Evidence you sent for ${file.course}`, bytes })
  }
  return parts
}

/** Erasure: every evidence file of the person's evidence, or uploaded by them for evidence not yet sent. */
export async function eraseEvidenceFiles(unit: UnitView, subject: { accountId?: string }): Promise<void> {
  if (!subject.accountId) return
  // An unsent upload's owner is the evidence id it waits under, which no evidence row holds yet.
  const owners = `SELECT id FROM training_evidence WHERE account_id IN (${accountScopeSql('?1')})
    UNION SELECT owner_id FROM core_files WHERE owner_type = ?2 AND slot = ?3 AND uploaded_by IN (${accountScopeSql('?1')}) AND owner_id NOT IN (SELECT id FROM training_evidence)`
  discardFiles(unit, { ownerType: EVIDENCE_OWNER, slot: EVIDENCE_SLOT, owners: { sql: owners, params: [subject.accountId, EVIDENCE_OWNER, EVIDENCE_SLOT] } })
}
