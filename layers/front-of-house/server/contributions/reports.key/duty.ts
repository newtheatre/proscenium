// Duties as a report's breakdown and filter (REP-19): every duty, archived ones too, since an old
// report may still count shifts of one.
import { all } from '#kit'

export default {
  label: 'front-of-house.report-keys.duty',
  async values() {
    return (await all<{ id: string, name: string }>('SELECT id, name FROM front_of_house_duties ORDER BY sort_order, lower(name)')).map(r => ({ value: r.id, label: r.name }))
  },
}
