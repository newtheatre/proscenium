// A document's page (GV-08): its versions newest first, each with its sign-offs, and what the person
// looking may do to it.
import { all, can, fact, first } from '#kit'
import type { Actor } from '#kit'
import { accountLabel, fileUrl } from '#modules/core'
import type { DocumentRow } from './documents'
import { documentKinds } from './kinds'
import { maySignOff } from './versions'

export interface VersionView {
  id: string
  number: number
  fileId: string | null
  url: string | null
  changeNote: string | null
  uploadedBy: string | null
  createdAt: number
  signOffs: { kind: string, by: string | null, capacity: string | null, signedAt: number }[]
}

type VersionRow = Omit<VersionView, 'signOffs' | 'uploadedBy' | 'url'> & { uploader: string | null }
type SignOffRow = { versionId: string, kind: string, accountId: string | null, capacity: string | null, signedAt: number }

async function label(id: string | null): Promise<string | null> {
  return id ? accountLabel(id) : null
}

export async function documentVersions(documentId: string): Promise<VersionView[]> {
  const [versions, signOffs] = await Promise.all([
    all<VersionRow>(`SELECT id, number, file_id AS fileId, change_note AS changeNote, uploaded_by AS uploader, created_at AS createdAt
      FROM governance_document_versions WHERE document_id = ? ORDER BY number DESC`, documentId),
    all<SignOffRow>(`SELECT s.version_id AS versionId, s.kind, s.account_id AS accountId, s.capacity, s.signed_at AS signedAt
      FROM governance_sign_offs s JOIN governance_document_versions v ON v.id = s.version_id WHERE v.document_id = ? ORDER BY s.signed_at, s.id`, documentId),
  ])
  return Promise.all(versions.map(async ({ uploader, ...v }) => ({
    ...v,
    url: v.fileId ? fileUrl(v.fileId) : null,
    uploadedBy: await label(uploader),
    signOffs: await Promise.all(signOffs.filter(s => s.versionId === v.id).map(async s => ({ kind: s.kind, by: await label(s.accountId), capacity: s.capacity, signedAt: s.signedAt }))),
  })))
}

/** Who owns it, as it reads: the post with its body, or the person. */
export async function ownerLabel(doc: DocumentRow): Promise<string | null> {
  if (doc.ownerAccountId) return accountLabel(doc.ownerAccountId)
  const post = await first<{ title: string }>('SELECT p.name || \' (\' || b.name || \')\' AS title FROM governance_posts p JOIN governance_bodies b ON b.id = p.body_id WHERE p.id = ?', doc.ownerPostId)
  return post?.title ?? null
}

export interface DocumentPermissions { mayEdit: boolean, mayUpload: boolean, maySignOff: boolean, mayRetire: boolean, mayPublish: boolean }

const NONE: DocumentPermissions = { mayEdit: false, mayUpload: false, maySignOff: false, mayRetire: false, mayPublish: false }

/** GV-15: a document whose kind's module is off is kept and readable, and nothing can be done to it. */
export async function documentPermissions(actor: Actor, doc: DocumentRow): Promise<DocumentPermissions> {
  const ref = ['governance.document', doc.id] as const
  const kind = (await documentKinds()).find(k => k.id === doc.kind)
  if (!kind) return NONE
  const [manage, upload, owner, signOff, publish] = await Promise.all([
    can(actor, 'governance.document.manage'), can(actor, 'governance.document.upload', ref), fact('governance.owns-document', actor, ref),
    maySignOff(actor, kind, doc), can(actor, 'governance.document.publish', ref),
  ])
  const live = doc.retiredAt === null
  return {
    mayEdit: live && manage.allowed,
    mayUpload: live && upload.allowed,
    maySignOff: live && signOff && doc.latest !== null,
    mayRetire: live && (manage.allowed || owner),
    mayPublish: live && kind.mayBePublic && doc.visibility !== 'public' && publish.allowed,
  }
}
