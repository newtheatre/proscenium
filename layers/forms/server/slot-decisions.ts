// A host deciding a response from its own screen, such as a programmer accepting a proposal on the
// board: the form's own decision move, made as that person would make it in review, in the host's unit.
import { first, nowMs, refuse, type Actor, type UnitView } from '#kit'
import type { Definition } from '../shared/engine'
import { hasStages, stageOf, staffMoves } from '../shared/engine'
import { getVersion, requireForm } from './forms'
import { getResponse } from './responses'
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
