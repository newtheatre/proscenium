// Who may read a document (data model, visibility): anyone with document.view reads everything; beyond
// them, a members document's version in force is open to members and a public one to anyone.
import { can, fact, first } from '#kit'
import type { Actor } from '#kit'
import type { DocumentRow } from './documents'

async function isMember(actor: Actor): Promise<boolean> {
  return actor.kind === 'person' && !!actor.accountId && !!await fact('core.member', actor)
}

export async function mayViewAll(actor: Actor, documentId: string): Promise<boolean> {
  return (await can(actor, 'governance.document.view', ['governance.document', documentId])).allowed
}

/** Whether the version in force is open to this person through the document's visibility. */
export async function mayReadCurrent(actor: Actor, doc: Pick<DocumentRow, 'visibility' | 'retiredAt'>): Promise<boolean> {
  if (doc.visibility === 'public') return true
  return doc.visibility === 'members' && await isMember(actor)
}

/** core.file-access: a viewer reads every version's file; anyone else only the file of the version in force. */
export async function mayReadDocumentFile(actor: Actor, documentId: string, fileId: string): Promise<boolean> {
  if (await mayViewAll(actor, documentId)) return true
  const row = await first<{ visibility: DocumentRow['visibility'], retiredAt: number | null, inForce: number }>(
    `SELECT d.visibility, d.retired_at AS retiredAt, v.number = (SELECT max(v2.number) FROM governance_document_versions v2
        JOIN governance_sign_offs s ON s.version_id = v2.id AND s.kind = 'approved' WHERE v2.document_id = d.id) AS inForce
      FROM governance_documents d JOIN governance_document_versions v ON v.document_id = d.id AND v.file_id = ? WHERE d.id = ?`, fileId, documentId)
  return !!row?.inForce && await mayReadCurrent(actor, row)
}
