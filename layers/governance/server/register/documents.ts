// The register's documents (GV-07, D1, D8): created against a declared kind, owned by exactly one post
// or person, attached to a record when the kind says so, retired rather than deleted.
import { z } from 'zod'
import { all, can, first, newId, nowMs, refuse, today, usePoint, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import type { RecordResolver } from '#modules/core'
import { DOCUMENT_LIMITS, VISIBILITIES } from '../../shared/governance'
import type { DocumentState, Visibility } from '../../shared/governance'
import { optionalText } from '../patch'
import { documentKinds, requireKind } from './kinds'
import type { DocumentKind } from './kinds'
import { addPolicyVersion, followedVersion } from './policies'
import { documentState } from './state'

const DAY = 86_400 // not-policy: seconds in a day
const owner = { ownerPostId: z.string().min(1).nullable().optional(), ownerAccountId: z.string().min(1).nullable().optional() }
const fields = {
  title: z.string().trim().min(1).max(DOCUMENT_LIMITS.title),
  summary: optionalText(DOCUMENT_LIMITS.summary),
  reviewEveryDays: z.number().int().min(1).max(DOCUMENT_LIMITS.reviewDays).nullable().optional(),
  visibility: z.enum(VISIBILITIES).exclude(['public']).optional(),
  ...owner,
}
export const documentInput = z.object({ kind: z.string().min(1), recordType: z.string().min(1).optional(), recordId: z.string().min(1).optional(), policyId: z.string().min(1).max(100).optional(), ...fields }) // not-policy: a sane length for an id
export const documentPatch = z.object(fields).partial()

export interface DocumentRow {
  id: string
  kind: string
  title: string
  summary: string | null
  recordType: string | null
  recordId: string | null
  /** GV-21: the policy page it follows, whose versions are its versions. */
  policyId: string | null
  ownerPostId: string | null
  ownerAccountId: string | null
  reviewEveryDays: number | null
  nextReviewOn: string | null
  visibility: Visibility
  retiredAt: number | null
  /** The highest version number, and the one now in force (signed off, or filed for a kind without sign-off). */
  latest: number | null
  current: number | null
  state: DocumentState
}

const COLUMNS = `d.id, d.kind, d.title, d.summary, d.record_type AS recordType, d.record_id AS recordId, d.policy_id AS policyId, d.owner_post_id AS ownerPostId,
  d.owner_account_id AS ownerAccountId, d.review_every_days AS reviewEveryDays, d.next_review_on AS nextReviewOn, d.visibility, d.retired_at AS retiredAt,
  (SELECT max(v.number) FROM governance_document_versions v WHERE v.document_id = d.id) AS latest,
  (SELECT max(v.number) FROM governance_document_versions v JOIN governance_sign_offs s ON s.version_id = v.id AND s.kind = 'approved' WHERE v.document_id = d.id) AS approved`

type Raw = Omit<DocumentRow, 'current' | 'state'> & { approved: number | null }

async function withState(rows: Raw[]): Promise<DocumentRow[]> {
  const [on, warning] = [await today(), Math.round((await useSetting('governance.documents.due-warning') as number) / DAY)]
  const kinds = new Map((await documentKinds()).map(k => [k.id, k]))
  return rows.map(({ approved, ...r }) => {
    const current = kinds.get(r.kind)?.signOffAbility ? approved : r.latest
    return { ...r, current, state: documentState({ retired: r.retiredAt !== null, current, nextReviewOn: r.nextReviewOn }, on, warning) }
  })
}

const URGENCY: Record<DocumentState, number> = { 'lapsed': 0, 'review-due': 1, 'draft': 2, 'current': 3, 'retired': 4 } // not-policy: the order the register sorts in

/** Most urgent first (screens, Documents): lapsed, review due, drafts, current, then retired; by title within each. */
export async function listDocuments(where = '1 = 1', ...params: unknown[]): Promise<DocumentRow[]> {
  const rows = await withState(await all<Raw>(`SELECT ${COLUMNS} FROM governance_documents d WHERE ${where} ORDER BY lower(d.title), d.id`, ...params))
  return rows.sort((a, b) => URGENCY[a.state] - URGENCY[b.state])
}

export async function requireDocument(id: string): Promise<DocumentRow> {
  const [row] = await listDocuments('d.id = ?', id)
  return row ?? refuse('core.not-found', 'There is no such document.', { status: 404 })
}

/** D1: exactly one owner, and a post that exists and is not archived. */
async function checkOwner(input: { ownerPostId?: string | null, ownerAccountId?: string | null }): Promise<void> {
  if (!input.ownerPostId === !input.ownerAccountId)
    refuse('governance.document.one-owner', 'A document has exactly one owner: a post or a person.', { status: 422, fields: { ownerPostId: 'Choose a post or a person.' } })
  if (input.ownerPostId && !await first('SELECT 1 FROM governance_posts WHERE id = ? AND archived_at IS NULL', input.ownerPostId))
    refuse('governance.document.no-post', 'There is no such post.', { status: 422, fields: { ownerPostId: 'Choose a post.' } })
}

/** D1: a kind that attaches to a record needs one of that type that exists; a standalone kind refuses one. */
async function checkRecord(kind: DocumentKind, input: { recordType?: string, recordId?: string }): Promise<void> {
  if (!kind.attachesTo) {
    if (input.recordType || input.recordId) refuse('governance.document.standalone', 'This kind of document is not attached to a record.', { status: 422 })
    return
  }
  const resolver = (await usePoint<RecordResolver>('core.record-resolver')).find(r => r.id === kind.attachesTo)?.value
  if (input.recordType !== kind.attachesTo || !input.recordId || !await resolver?.resolve(input.recordId))
    refuse('governance.document.no-record', 'This kind of document belongs to a record, and that record was not found.', { status: 422 })
}

/** D1: document managers create any kind; a kind may also let those with its ability on the record create one. */
async function refuseCreate(actor: Actor, kind: DocumentKind, input: { recordType?: string, recordId?: string }): Promise<void> {
  if ((await can(actor, 'governance.document.manage')).allowed) return
  if (kind.createAbility && input.recordType && input.recordId && (await can(actor, kind.createAbility as never, [input.recordType, input.recordId])).allowed) return
  refuse('core.access.denied', 'You cannot add this kind of document.', { status: 403 })
}

export async function createDocument(unit: UnitView, actor: Actor, input: z.infer<typeof documentInput>): Promise<string> {
  const kind = await requireKind(input.kind)
  await refuseCreate(actor, kind, input)
  await checkRecord(kind, input)
  await checkOwner(input)
  const followed = input.policyId ? await followedVersion(kind.id, input.policyId) : null
  const id = newId('gvd')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO governance_documents (id, kind, title, summary, record_type, record_id, policy_id, owner_post_id, owner_account_id, review_every_days, visibility, created_by, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [id, kind.id, input.title, input.summary || null, input.recordType ?? null, input.recordId ?? null, input.policyId ?? null, input.ownerPostId ?? null, input.ownerAccountId ?? null,
      input.reviewEveryDays ?? null, input.visibility ?? 'staff', actor.accountId ?? null, at, at],
  })
  unit.audit({ action: 'create', record: ['governance.document', id], detail: { kind: kind.id, recordType: input.recordType ?? null } })
  // GV-21: a document following a policy page starts with the page as it reads now.
  if (followed) addPolicyVersion(unit, { documentId: id, number: 1, policyVersionId: followed, by: actor.accountId ?? null, note: null })
  return id
}

const PATCHABLE: Record<string, string> = { title: 'title', summary: 'summary', reviewEveryDays: 'review_every_days', visibility: 'visibility', ownerPostId: 'owner_post_id', ownerAccountId: 'owner_account_id' }

export async function changeDocument(unit: UnitView, doc: DocumentRow, patch: z.infer<typeof documentPatch>): Promise<void> {
  if (doc.retiredAt !== null) refuse('governance.document.retired', 'This document is retired.', { status: 409 })
  if ('ownerPostId' in patch || 'ownerAccountId' in patch) {
    const both = { ownerPostId: patch.ownerPostId ?? null, ownerAccountId: patch.ownerAccountId ?? null }
    await checkOwner(both)
    Object.assign(patch, both)
  }
  const keys = Object.keys(patch).filter(k => k in PATCHABLE) as (keyof typeof patch)[]
  if (!keys.length) return
  unit.add({
    sql: `UPDATE governance_documents SET ${keys.map(k => `${PATCHABLE[k]} = ?`).join(', ')}, updated_at = ? WHERE id = ? AND retired_at IS NULL`,
    params: [...keys.map(k => (k === 'summary' ? patch[k] || null : patch[k] ?? null)), nowMs(), doc.id],
  }).expect(1, { code: 'governance.document.retired', reason: 'This document is retired.' })
  unit.audit({ action: 'update', record: ['governance.document', doc.id], detail: { fields: keys } })
}

/** D8: retired documents leave every readiness line and stay readable to whoever could read them. */
export function retireDocument(unit: UnitView, actor: Actor, doc: DocumentRow): void {
  unit.add({ sql: 'UPDATE governance_documents SET retired_at = ?, retired_by = ?, updated_at = ? WHERE id = ? AND retired_at IS NULL', params: [nowMs(), actor.accountId ?? null, nowMs(), doc.id] })
    .expect(1, { code: 'governance.document.retired', reason: 'This document is already retired.' })
  unit.audit({ action: 'update', record: ['governance.document', doc.id], detail: { retired: true } })
}
