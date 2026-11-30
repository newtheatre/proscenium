// Training records awarded in the period, by course and how they were earned: the way to learn of the
// sign-off that completed the course (W1), or direct for a direct award.
import { defineMeasure } from '#kit'
import { counted, wayOf } from '../../measures'

const COMPLETING = `(SELECT st.kind FROM json_each(r.sign_off_ids) j JOIN training_sign_offs s ON s.id = j.value
  JOIN training_course_steps st ON st.id = s.step_id ORDER BY s.occurred_on DESC, s.created_at DESC, s.id DESC LIMIT 1)`

export default defineMeasure({
  label: 'training.measures.completions',
  unit: 'count',
  combine: 'sum',
  by: ['training.course', 'training.route-kind', 'month'],
  ability: 'training.record.view',
  read: query => counted(query, {
    keys: { 'training.course': 'r.course_id', 'training.route-kind': `CASE WHEN r.origin = 'steps' THEN ${wayOf(COMPLETING)} ELSE 'direct' END` },
    at: 'r.awarded_at',
    from: 'FROM training_records r WHERE 1 = 1',
  }),
})
