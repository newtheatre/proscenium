// People's first attempt at each quiz step, in the month they made it.
import { defineMeasure } from '#kit'
import { counted, FIRST_ATTEMPTS } from '../../measures'

export default defineMeasure({
  label: 'training.measures.quiz-first-attempts',
  unit: 'count',
  combine: 'sum',
  by: ['training.quiz-step', 'month'],
  ability: 'training.record.view',
  read: query => counted(query, { keys: { 'training.quiz-step': 'a.step_id' }, at: 'a.created_at', from: FIRST_ATTEMPTS }),
})
