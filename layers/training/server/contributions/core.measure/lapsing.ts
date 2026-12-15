// Training records still standing whose date falls in the period, so they lapse unless renewed.
import { defineMeasure } from '#kit'
import { counted } from '../../measures'

export default defineMeasure({
  label: 'training.measures.lapsing',
  unit: 'count',
  combine: 'sum',
  by: ['training.course', 'month'],
  ability: 'training.record.view',
  read: query => counted(query, { keys: { 'training.course': 'r.course_id' }, at: 'r.expires_at', from: 'FROM training_records r WHERE r.status = \'awarded\'' }),
})
