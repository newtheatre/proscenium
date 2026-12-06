// Screen 6: the proposal an entry came from, read back as the proposer answered it. Forms' own read
// rule holds: only somebody who may read the responses of the season's call form sees it.
import { all, can, first } from '#kit'
import type { Actor } from '#kit'
import { slotForms, slotResponseAnswers } from '#modules/forms'
import { CALL_SLOT, callRef } from './call'

export type Proposal = Awaited<ReturnType<typeof slotResponseAnswers>>

interface Node { kind?: string, id?: string, key?: string, items?: Node[] }
/** Every question's id by its key, through groups and rows. */
function idsByKey(nodes: Node[], out = new Map<string, string>()): Map<string, string> {
  for (const n of nodes) {
    if (n.kind === 'question' && n.key && n.id) out.set(n.key, n.id)
    if (n.items) idsByKey(n.items, out)
  }
  return out
}

/**
 * PP-40: the people named on the proposal with an address that no account has verified, so the entry
 * can say why they are not among its people (only a verified address puts somebody there).
 */
async function unmatchedOf(proposal: NonNullable<Proposal>): Promise<string[]> {
  const ids = idsByKey(proposal.definition.pages.map(p => ({ items: p.items as Node[] })))
  const [nameId, emailId] = [ids.get('team_name'), ids.get('team_email')]
  if (!nameId || !emailId) return []
  const named = new Map<number, { name?: string, email?: string }>()
  for (const a of proposal.answers) {
    if ((a.questionId !== nameId && a.questionId !== emailId) || typeof a.value !== 'string' || !a.value.trim()) continue
    const one = named.get(a.repeatIndex) ?? {}
    if (a.questionId === nameId) one.name = a.value.trim()
    else one.email = a.value.trim().toLowerCase()
    named.set(a.repeatIndex, one)
  }
  const asked = [...named.values()].filter((p): p is { name: string, email: string } => !!p.name && !!p.email)
  if (!asked.length) return []
  const known = new Set((await all<{ address: string }>(`SELECT DISTINCT e.address FROM core_account_emails e JOIN core_accounts a ON a.id = e.account_id
    WHERE e.address IN (SELECT value FROM json_each(?)) AND e.verified_at IS NOT NULL AND a.anonymised_at IS NULL`, JSON.stringify(asked.map(p => p.email)))).map(r => r.address))
  return asked.filter(p => !known.has(p.email)).map(p => p.name)
}

export async function proposalOf(actor: Actor, entryId: string): Promise<{ proposal: Proposal, unmatched: string[] }> {
  const row = await first<{ sourceRef: string | null, seasonId: string }>(`SELECT e.source_ref AS sourceRef, pl.season_id AS seasonId
    FROM programme_planning_entries e JOIN programme_planning_plans pl ON pl.id = e.plan_id WHERE e.id = ?`, entryId)
  const prefix = callRef('')
  if (!row?.sourceRef?.startsWith(prefix)) return { proposal: null, unmatched: [] }
  const { forms } = await slotForms(CALL_SLOT, row.seasonId, actor)
  const reads = await Promise.all(forms.map(f => can(actor, 'forms.response.read', ['forms.form', f.formId]).then(d => !!d.allowed)))
  if (!reads.some(Boolean)) return { proposal: null, unmatched: [] }
  const proposal = await slotResponseAnswers(CALL_SLOT, row.sourceRef.slice(prefix.length))
  return { proposal, unmatched: proposal ? await unmatchedOf(proposal) : [] }
}
