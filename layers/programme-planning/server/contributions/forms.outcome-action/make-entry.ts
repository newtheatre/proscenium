// Programme planning's action on forms.outcome-action (C4, C5): the proposal's entry on the board,
// made when it arrives and brought up to date when it is sent back while still a candidate. The
// call templates put it on the arrival and resubmit moves. Imports nothing from forms.
import type { UnitView } from '#kit'
import { CALL_SLOT, callFields, makeEntry } from '../../call'
import type { CallAnswers } from '../../call'

export default {
  key: 'programme-planning.make-entry',
  label: 'programme-planning.forms.make-entry.label',
  slot: CALL_SLOT,
  inputs: [
    { key: 'title', label: 'programme-planning.forms.make-entry.title', required: true, types: ['text.short'] },
    { key: 'minutes', label: 'programme-planning.forms.make-entry.minutes', types: ['number'] },
    { key: 'getIn', label: 'programme-planning.forms.make-entry.get-in', types: ['number'] },
    { key: 'getOut', label: 'programme-planning.forms.make-entry.get-out', types: ['number'] },
    { key: 'wanted', label: 'programme-planning.forms.make-entry.wanted', types: ['number'] },
    { key: 'rights', label: 'programme-planning.forms.make-entry.rights', types: ['yesno'] },
    { key: 'needs', label: 'programme-planning.forms.make-entry.needs', types: ['choice.multiple'] },
    { key: 'slots', label: 'programme-planning.forms.make-entry.slots', types: ['record'] },
    { key: 'collections', label: 'programme-planning.forms.make-entry.collections', types: ['record'] },
    {
      key: 'windows',
      label: 'programme-planning.forms.make-entry.windows',
      fields: [
        { key: 'kind', label: 'programme-planning.forms.make-entry.window-kind', types: ['choice.single', 'choice.dropdown'] },
        { key: 'from', label: 'programme-planning.forms.make-entry.window-from', required: true, types: ['datetime'] },
        { key: 'to', label: 'programme-planning.forms.make-entry.window-to', required: true, types: ['datetime'] },
      ],
    },
    {
      key: 'team',
      label: 'programme-planning.forms.make-entry.team',
      fields: [
        { key: 'name', label: 'programme-planning.forms.accept-entry.team-name', required: true, types: ['text.short'] },
        { key: 'role', label: 'programme-planning.forms.accept-entry.team-role', required: true, types: ['text.short'] },
        { key: 'email', label: 'programme-planning.forms.make-entry.team-email', types: ['email'] },
      ],
    },
  ],

  async preview(call: Omit<CallAnswers, 'runId'>) {
    const fields = await callFields(call.input)
    if (!fields) return { lines: [], blocked: 'programme-planning.forms.make-entry.no-title' }
    return { lines: [{ label: 'programme-planning.forms.make-entry.title', value: fields.title }] }
  },

  run: (unit: UnitView, call: CallAnswers) => makeEntry(unit, call),
}
