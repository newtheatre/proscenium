// Schemes as a report's breakdown and filter (REP-22): every one, archived ones too, as old figures name them.
import { all } from '#kit'

export default {
  label: 'membership.report-keys.scheme',
  async values() {
    return (await all<{ id: string, name: string }>('SELECT id, name FROM membership_schemes ORDER BY lower(name)')).map(r => ({ value: r.id, label: r.name }))
  },
}
