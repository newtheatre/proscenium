// Programme planning's action on forms.outcome-action (E4, PP-10): accepting a proposal in review
// makes its draft production, credits and link together, once. Imports nothing from forms.
import type { UnitView } from '#kit'
import { CALL_SLOT, acceptEntry, callEntry } from '../../call'
import type { CallAnswers } from '../../call'

export default {
  key: 'programme-planning.accept-entry',
  label: 'programme-planning.forms.accept-entry.label',
  slot: CALL_SLOT,
  inputs: [],

  async preview(call: Omit<CallAnswers, 'runId'>) {
    const found = await callEntry(call.response.id)
    if (!found) return { lines: [], blocked: 'programme-planning.forms.accept-entry.not-yet' }
    if (found.entry.state !== 'candidate') return { lines: [], blocked: 'programme-planning.forms.accept-entry.decided' }
    return { lines: [{ label: 'programme-planning.forms.accept-entry.production', value: found.entry.title }] }
  },

  run: (unit: UnitView, call: CallAnswers) => acceptEntry(unit, call),
}
