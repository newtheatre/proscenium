// Places on sessions held in the period, by how they ended (booked, attended, absent), course and month.
import { defineMeasure } from '#kit'
import { counted } from '../../measures'

export default defineMeasure({
  label: 'training.measures.session-attendance',
  unit: 'count',
  combine: 'sum',
  by: ['training.place-outcome', 'training.course', 'month'],
  ability: 'training.record.view',
  read: query => counted(query, {
    keys: { 'training.place-outcome': 'p.state', 'training.course': 's.course_id' },
    at: 's.starts_at',
    from: 'FROM training_session_places p JOIN training_sessions s ON s.id = p.session_id WHERE p.state IN (\'booked\', \'attended\', \'absent\')',
  }),
})
