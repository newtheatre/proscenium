// GV-21: a policy document that follows one of the site's policy pages. Its versions point at the
// page's versions instead of files; the daily task adds one when the page comes to read differently.
import { all, newId, nowMs, refuse } from '#kit'
import type { UnitView } from '#kit'
import { currentPolicyVersion, listPolicies } from '#modules/core'

export const POLICY_KIND = 'governance.policy'
const CHANGED = 'The policy page\'s wording changed.'
const PAGE = 100 // not-policy: a bound on one run; the next run carries on

/** The page's version as it reads now, for a new document following it; refuses another kind or no such page. */
export async function followedVersion(kind: string, policyId: string): Promise<string> {
  if (kind !== POLICY_KIND) refuse('governance.document.not-a-policy', 'Only a policy can follow a policy page.', { status: 422, fields: { policyId: 'Choose the kind Policy, or no page.' } })
  const version = await currentPolicyVersion(policyId)
  return version?.id ?? refuse('governance.document.no-policy', 'There is no such policy page.', { status: 422, fields: { policyId: 'Choose a policy page.' } })
}

/** A version that is the page's version, numbered one past the highest by the same conditional insert as an upload (D2). */
export function addPolicyVersion(unit: UnitView, input: { documentId: string, number: number, policyVersionId: string, by: string | null, note: string | null }): void {
  unit.add({
    sql: `INSERT INTO governance_document_versions (id, document_id, number, policy_version_id, change_note, uploaded_by, created_at)
          SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM governance_document_versions WHERE document_id = ? AND number >= ?)`,
    params: [newId('gdv'), input.documentId, input.number, input.policyVersionId, input.note, input.by, nowMs(), input.documentId, input.number],
  }).expect(1, { code: 'governance.document.version-taken', reason: 'Someone added a version at the same time. Reload and try again.' })
  unit.audit({ action: 'create', record: ['governance.document', input.documentId], detail: { version: input.number } })
}

export interface Behind { documentId: string, number: number, policyVersionId: string }

/** Live documents whose page now reads differently from their latest version. */
export async function documentsBehind(): Promise<Behind[]> {
  const docs = await all<{ id: string, policyId: string, latest: number, pv: string | null }>(`SELECT d.id, d.policy_id AS policyId, v.number AS latest, v.policy_version_id AS pv
    FROM governance_documents d JOIN governance_document_versions v ON v.document_id = d.id
    WHERE d.policy_id IS NOT NULL AND d.retired_at IS NULL AND v.number = (SELECT max(number) FROM governance_document_versions WHERE document_id = d.id)
    ORDER BY d.id LIMIT ?`, PAGE)
  const behind: Behind[] = []
  for (const doc of docs) {
    const now = await currentPolicyVersion(doc.policyId)
    if (now && now.id !== doc.pv) behind.push({ documentId: doc.id, number: doc.latest + 1, policyVersionId: now.id })
  }
  return behind
}

export const catchUp = (unit: UnitView, doc: Behind) => addPolicyVersion(unit, { ...doc, by: null, note: CHANGED })

/** The pages a policy document may follow. */
export async function policyPages(): Promise<{ id: string, title: string }[]> {
  return (await listPolicies()).map(p => ({ id: p.id, title: p.title }))
}
