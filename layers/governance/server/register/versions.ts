// Versions and sign-offs (D2 to D6, D9): a version is numbered one past the highest by a conditional
// insert; only the latest may be approved; a sign-off sets the next review date in the same batch.
import { z } from 'zod'
import { can, first, newId, nowMs, ownRecordExempt, refuse, today } from '#kit'
import type { Actor, UnitView } from '#kit'
import { previousDate } from '#kit/clock'
import { attachFile, canonicalAccount } from '#modules/core'
import { DOCUMENT_LIMITS, LIMITS } from '../../shared/governance'
import type { SignOffKind } from '../../shared/governance'
import { minutesSignedOff } from '../meetings/minutes'
import { postsHeld } from '../office'
import { optionalText } from '../patch'
import { requireKind, reviewDays } from './kinds'
import type { DocumentKind } from './kinds'
import type { DocumentRow } from './documents'

export const SLOT = 'governance.document-version'
export const versionInput = z.object({ fileId: z.string().min(1), changeNote: optionalText(DOCUMENT_LIMITS.changeNote) })
export const signOffInput = z.object({ kind: z.enum(['approved', 'reviewed-unchanged']), number: z.number().int().min(1) })

function refuseRetired(doc: DocumentRow): void {
  if (doc.retiredAt !== null) refuse('governance.document.retired', 'This document is retired.', { status: 409 })
}

/** D2: the next number, claimed by a conditional insert so two uploads at once cannot share it. */
export async function uploadVersion(unit: UnitView, actor: Actor, doc: DocumentRow, input: z.infer<typeof versionInput>): Promise<{ id: string, number: number }> {
  refuseRetired(doc)
  if (doc.policyId) refuse('governance.document.follows-policy', 'This document follows a policy page, so its versions come from the page.', { status: 409, remedy: 'Change the policy page; the new wording arrives as a version by the next morning.' })
  await attachFile(unit, input.fileId, { slot: SLOT, ownerType: 'governance.document', ownerId: doc.id })
  const id = newId('gdv')
  const number = (doc.latest ?? 0) + 1
  unit.add({
    sql: `INSERT INTO governance_document_versions (id, document_id, number, file_id, change_note, uploaded_by, created_at)
          SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM governance_document_versions WHERE document_id = ? AND number >= ?)`,
    params: [id, doc.id, number, input.fileId, input.changeNote ?? null, actor.accountId ?? null, nowMs(), doc.id, number],
  }).expect(1, { code: 'governance.document.version-taken', reason: 'Someone uploaded a version at the same time. Reload and try again.' })
  unit.audit({ action: 'create', record: ['governance.document', doc.id], detail: { version: number } })
  unit.announce('governance.document.filed', { documentId: doc.id, versionId: id, kind: doc.kind, recordType: doc.recordType, recordId: doc.recordId }, { record: ['governance.document', doc.id] })
  return { id, number }
}

/** Who may sign off: the kind's ability on the attached record, else on the document itself. */
export async function maySignOff(actor: Actor, kind: DocumentKind, doc: DocumentRow): Promise<boolean> {
  if (!kind.signOffAbility) return false
  const ref: readonly [string, string] = kind.attachesTo && doc.recordType && doc.recordId ? [doc.recordType, doc.recordId] : ['governance.document', doc.id]
  return (await can(actor, kind.signOffAbility as never, ref)).allowed
}

async function targetVersion(doc: DocumentRow, kind: SignOffKind, number: number): Promise<{ id: string, uploadedBy: string | null }> {
  if (kind === 'approved' && number !== doc.latest)
    refuse('governance.document.not-latest', 'Only the latest version can be signed off.', { status: 409, remedy: 'Reload to see the latest version.' })
  if (kind === 'reviewed-unchanged' && (doc.current === null || number !== doc.current))
    refuse('governance.document.no-current', 'Only the version in force can be reviewed unchanged.', { status: 409 })
  const row = await first<{ id: string, uploadedBy: string | null }>('SELECT id, uploaded_by AS uploadedBy FROM governance_document_versions WHERE document_id = ? AND number = ?', doc.id, number)
  return row ?? refuse('core.not-found', 'There is no such version.', { status: 404 })
}

/** D4: the uploader of a version may not approve it where the kind wants a second person; an Owner may. */
async function refuseOwnUpload(actor: Actor, kind: DocumentKind, uploadedBy: string | null): Promise<void> {
  if (!kind.separateSigner || !uploadedBy || !actor.accountId) return
  if (await canonicalAccount(actor.accountId) !== await canonicalAccount(uploadedBy)) return
  if (await ownRecordExempt(actor)) return
  refuse('core.access.own-record', 'You uploaded this version, so someone else must sign it off.', { status: 403, remedy: 'Ask another person who signs off these documents.' })
}

/** D3 to D6: approve the latest version, or review the current one unchanged; the review date moves on. */
export async function signOff(unit: UnitView, actor: Actor, doc: DocumentRow, input: z.infer<typeof signOffInput>): Promise<{ nextReviewOn: string | null }> {
  refuseRetired(doc)
  const kind = await requireKind(doc.kind)
  if (!await maySignOff(actor, kind, doc)) refuse('core.access.denied', 'You cannot sign off this document.', { status: 403 })
  const version = await targetVersion(doc, input.kind, input.number)
  if (input.kind === 'approved') await refuseOwnUpload(actor, kind, version.uploadedBy)
  const days = await reviewDays(kind, doc.reviewEveryDays)
  const nextReviewOn = days === null ? null : previousDate(await today(), -days)
  const capacity = actor.accountId ? (await postsHeld(actor.accountId)).join(', ').slice(0, LIMITS.postName) || null : null
  const at = nowMs()
  unit.add({ sql: 'INSERT INTO governance_sign_offs (id, version_id, kind, account_id, capacity, signed_at) VALUES (?, ?, ?, ?, ?, ?)', params: [newId('gvs'), version.id, input.kind, actor.accountId ?? null, capacity, at] })
  unit.add({ sql: 'UPDATE governance_documents SET next_review_on = ?, updated_at = ? WHERE id = ? AND retired_at IS NULL', params: [nextReviewOn, at, doc.id] })
    .expect(1, { code: 'governance.document.retired', reason: 'This document is retired.' })
  unit.audit({ action: 'update', record: ['governance.document', doc.id], detail: { signOff: input.kind, version: input.number } })
  unit.announce('governance.document.signed-off', { documentId: doc.id, versionId: version.id, kind: doc.kind, recordType: doc.recordType, recordId: doc.recordId, signedAt: at }, { record: ['governance.document', doc.id] })
  minutesSignedOff(unit, doc, input.kind)
  return { nextReviewOn }
}

/** D9: a published document's current file is readable by anyone; only kinds that allow it. */
export async function publishDocument(unit: UnitView, doc: DocumentRow): Promise<void> {
  refuseRetired(doc)
  const kind = await requireKind(doc.kind)
  if (!kind.mayBePublic) refuse('governance.document.not-public', 'This kind of document cannot be made public.', { status: 422 })
  unit.add({ sql: 'UPDATE governance_documents SET visibility = ?, updated_at = ? WHERE id = ? AND retired_at IS NULL', params: ['public', nowMs(), doc.id] })
    .expect(1, { code: 'governance.document.retired', reason: 'This document is retired.' })
  unit.audit({ action: 'update', record: ['governance.document', doc.id], detail: { visibility: 'public' } })
}
