// Screen 6: the proposal an entry came from, read back as the proposer answered it. Forms' own read
// rule holds: only somebody who may read the responses of the season's call form sees it.
import { can, first } from '#kit'
import type { Actor } from '#kit'
import { slotForms, slotResponseAnswers } from '#modules/forms'
import { CALL_SLOT, callRef } from './call'

export type Proposal = Awaited<ReturnType<typeof slotResponseAnswers>>

export async function proposalOf(actor: Actor, entryId: string): Promise<{ proposal: Proposal }> {
  const row = await first<{ sourceRef: string | null, seasonId: string }>(`SELECT e.source_ref AS sourceRef, pl.season_id AS seasonId
    FROM programme_planning_entries e JOIN programme_planning_plans pl ON pl.id = e.plan_id WHERE e.id = ?`, entryId)
  const prefix = callRef('')
  if (!row?.sourceRef?.startsWith(prefix)) return { proposal: null }
  const { forms } = await slotForms(CALL_SLOT, row.seasonId, actor)
  const reads = await Promise.all(forms.map(f => can(actor, 'forms.response.read', ['forms.form', f.formId]).then(d => !!d.allowed)))
  if (!reads.some(Boolean)) return { proposal: null }
  return { proposal: await slotResponseAnswers(CALL_SLOT, row.sourceRef.slice(prefix.length)) }
}
