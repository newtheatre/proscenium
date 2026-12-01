// Passes as a report's breakdown and filter: every pass type, retired ones too, as old sales name them.
import { all } from '#kit'

export default {
  label: 'box-office.report-keys.pass-type',
  async values() {
    return (await all<{ id: string, name: string }>('SELECT id, name FROM box_office_pass_types ORDER BY lower(name)')).map(r => ({ value: r.id, label: r.name }))
  },
}
