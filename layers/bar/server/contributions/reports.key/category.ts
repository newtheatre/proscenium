// Categories as a report's breakdown and filter (REP-21), in the till's order.
import { all } from '#kit'

export default {
  label: 'bar.report-keys.category',
  async values() {
    return (await all<{ id: string, name: string }>('SELECT id, name FROM bar_categories ORDER BY position, lower(name)')).map(r => ({ value: r.id, label: r.name }))
  },
}
