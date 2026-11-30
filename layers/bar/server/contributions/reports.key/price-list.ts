// Price lists as a report's breakdown and filter (REP-21).
import { all } from '#kit'

export default {
  label: 'bar.report-keys.price-list',
  async values() {
    return (await all<{ id: string, name: string }>('SELECT id, name FROM bar_price_lists ORDER BY lower(name)')).map(r => ({ value: r.id, label: r.name }))
  },
}
