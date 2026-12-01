// A host deciding a response from its own screen, such as a programmer accepting a proposal on the
// board, or withdrawing one when what it was sent for is withdrawn, in the host's unit.
import { first, nowMs, refuse, type Actor, type UnitView } from '#kit'
import type { Definition, Stage } from '../shared/engine'
import { hasStages, stageOf, staffMoves } from '../shared/engine'
import { getVersion, requireForm } from './forms'
import { getResponse, recordMove, WITHDRAWN_MOVE } from './responses'
import { closeRounds } from './review'
import { moveResponse, stageIn } from './stages'

/**
 * Moves a response in the host's slot to the form's approved or declined stage. Nothing happens to a
 * response that is gone, has no stages or is there already; one with no such move open now is refused.
 */
export async function decideSlotResponse(unit: UnitView, input: { slot: string, responseId: string, outcome: 'approved' | 'declined', actor: Actor }): Promise<void> {
  const response = await getResponse(input.responseId)
  if (!response || response.state !== 'submitted') return
  const place = await first<{ slotKey: string }>('SELECT slot_key AS slotKey FROM forms_placements WHERE id = ?', response.placementId)
  if (place?.slotKey !== input.slot) return refuse('forms.response.not-found', 'There is no response here.', { status: 404 }) // not-policy: HTTP status
  const def = JSON.parse((await getVersion(response.versionId))!.definition) as Definition
  if (!hasStages(def) || stageIn(def, response).kind === input.outcome) return
  const move = staffMoves(def, response.stageKey, true).find(t => stageOf(def, t.to)?.kind === input.outcome && !t.needsReason)
  if (!move) return refuse('forms.decision.not-open', 'The form cannot be decided this way from where the response is now.', { status: 409, remedy: 'Open the response to see where it is, and decide it there once it can be.' }) // not-policy: HTTP status
  await moveResponse(unit, { form: await requireForm(response.formId), response, def, transitionKey: move.key, actor: input.actor, note: null, at: nowMs() })
}

/**
 * Withdraws a response in the host's slot because the host withdrew what it was sent for. It leaves
 * every queue and review round and frees its place; nothing is deleted, and retention runs as before.
 */
export async function withdrawSlotResponse(unit: UnitView, input: { slot: string, responseId: string, actorId: string | null }): Promise<void> {
  const response = await getResponse(input.responseId)
  if (!response || response.state !== 'submitted') return
  const place = await first<{ slotKey: string }>('SELECT slot_key AS slotKey FROM forms_placements WHERE id = ?', response.placementId)
  if (place?.slotKey !== input.slot) return refuse('forms.response.not-found', 'There is no response here.', { status: 404 }) // not-policy: HTTP status
  const at = nowMs()
  unit.add({
    sql: 'UPDATE forms_responses SET state = \'withdrawn\', unique_key = NULL, stage_note = NULL, updated_at = ?2 WHERE id = ?1 AND state = \'submitted\' AND stage_key IS ?3',
    params: [response.id, at, response.stageKey],
  }).expect(1, { code: 'forms.stage.moved', reason: 'This response has just been moved by somebody else.', remedy: 'Open it again to see where it is now.' })
  unit.add({ sql: 'UPDATE forms_placements SET response_count = MAX(0, response_count - 1) WHERE id = ?', params: [response.placementId] })
  closeRounds(unit, response.id, at)
  if (response.stageKey && response.stageKind)
    recordMove(unit, { responseId: response.id, from: response.stageKey, to: { key: response.stageKey, name: response.stageKey, kind: response.stageKind as Stage['kind'] }, transitionKey: WITHDRAWN_MOVE, revision: response.currentRevision, actorId: input.actorId, at })
  unit.audit({ action: 'state', record: ['forms.response', response.id], detail: { formId: response.formId, withdrawn: true, by: 'host' } })
  unit.announce('forms.response.withdrawn', { responseId: response.id, formId: response.formId }, { record: ['forms.response', response.id] })
}
