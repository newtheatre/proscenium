// Promotions as a report's breakdown and filter: every one, retired ones too, since old savings name them.
import { all } from '#kit'

export default {
  label: 'promotions.report-keys.promotion',
  async values() {
    return (await all<{ id: string, name: string }>('SELECT id, name FROM promotions_promotions ORDER BY lower(name)')).map(r => ({ value: r.id, label: r.name }))
  },
}
