// GV-15, GV-16: documents attached to another module's records. Governance adds the Documents tab and
// the readiness line to these record types; a kind attaching to another type needs it added here.
import { can, first, siteWords } from '#kit'
import type { Actor } from '#kit'
import { listDocuments } from './documents'
import { documentKinds } from './kinds'
import type { DocumentKind } from './kinds'

interface Attachable { view: string, tab: (id: string) => string }

export const ATTACHABLE: Record<string, Attachable> = {
  'core.production': { view: 'core.production.view', tab: id => `/console/programme/productions/${encodeURIComponent(id)}?tab=governance.production-documents` },
}

const IN_FORCE = new Set(['current', 'review-due'])

export async function kindsFor(recordType: string): Promise<DocumentKind[]> {
  return (await documentKinds()).filter(k => k.attachesTo === recordType)
}

/** The kinds a record's tab offers, and whether this person may start one there (D1). */
export async function recordKinds(actor: Actor, recordType: string, recordId: string): Promise<{ id: string, label: string, mayCreate: boolean }[]> {
  const manage = (await can(actor, 'governance.document.manage')).allowed
  return Promise.all((await kindsFor(recordType)).map(async k => ({
    id: k.id,
    label: k.label,
    mayCreate: manage || (!!k.createAbility && (await can(actor, k.createAbility as never, [recordType, recordId])).allowed),
  })))
}

/** The record a document is attached to, with the ability that views it, when Governance shows it there. */
export async function attachedRecord(documentId: string): Promise<{ type: string, id: string, view: string } | null> {
  const row = await first<{ type: string | null, id: string | null }>('SELECT record_type AS type, record_id AS id FROM governance_documents WHERE id = ?', documentId)
  const attachable = row?.type && row.id ? ATTACHABLE[row.type] : undefined
  return attachable ? { type: row!.type!, id: row!.id!, view: attachable.view } : null
}

/** GV-16: one readiness line for the record's required kinds, done while each has a version in force. */
export async function requiredLine(recordType: string, recordId: string): Promise<{ done: boolean, sentence: string, link: string, needed: boolean } | null> {
  const required = (await kindsFor(recordType)).filter(k => k.required)
  if (!required.length) return null
  const docs = await listDocuments('d.record_type = ? AND d.record_id = ?', recordType, recordId)
  const done = required.every(k => docs.some(d => d.kind === k.id && IN_FORCE.has(d.state)))
  const words = siteWords()
  const labels = required.map(k => words(k.label))
  const list = labels.length > 1 ? `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}` : labels[0]
  return { done, sentence: `In force: ${list}`, link: ATTACHABLE[recordType]!.tab(recordId), needed: true }
}
