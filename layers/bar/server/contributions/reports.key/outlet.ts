// Outlets as a report's breakdown and filter (REP-21): every one, closed ones too, as old takings name them.
import { all } from '#kit'

export default {
  label: 'bar.report-keys.outlet',
  async values() {
    return (await all<{ id: string, name: string }>('SELECT id, name FROM bar_outlets ORDER BY lower(name)')).map(r => ({ value: r.id, label: r.name }))
  },
}
