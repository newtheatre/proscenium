// Courses as a report's breakdown, retired ones too.
import { all } from '#kit'

export default {
  label: 'training.report-keys.course',
  async values() {
    return (await all<{ id: string, title: string }>('SELECT id, title FROM training_courses ORDER BY lower(title)')).map(r => ({ value: r.id, label: r.title }))
  },
}
