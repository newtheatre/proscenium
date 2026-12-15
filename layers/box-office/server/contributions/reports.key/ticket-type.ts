// Ticket types as a report's breakdown and filter (REP-43): every type, archived ones too, since an
// old report may still count tickets on one. A pass's entries are named by their pass (`pass:<id>`).
import { all, wordsFrom } from '#kit'
import catalogue from '../../../i18n/en-GB.json'
import { HIDDEN_TYPE } from '../../ticket-types'

const say = wordsFrom(catalogue)

export default {
  label: 'box-office.report-keys.ticket-type',
  async values() {
    const [types, passes] = await Promise.all([
      all<{ id: string, name: string }>(`SELECT id, name FROM box_office_ticket_types WHERE managed_by IS NOT '${HIDDEN_TYPE}' ORDER BY lower(name)`),
      all<{ id: string, name: string }>('SELECT id, name FROM box_office_pass_types ORDER BY lower(name)'),
    ])
    return [
      ...types.map(r => ({ value: r.id, label: r.name })),
      ...passes.map(r => ({ value: `pass:${r.id}`, label: say('box-office.report-keys.pass-entry', { pass: r.name }) })),
    ]
  },
}
