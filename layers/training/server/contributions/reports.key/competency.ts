// Competencies as a report's breakdown (REP-23): retired ones too, since an old period may count them.
import { all } from '#kit'

export default {
  label: 'training.report-keys.competency',
  async values() {
    return (await all<{ id: string, title: string }>('SELECT id, title FROM training_competencies ORDER BY lower(title)')).map(r => ({ value: r.id, label: r.title }))
  },
}
