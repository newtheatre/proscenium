// The share of first attempts at a quiz step that passed.
import { defineMeasure } from '#kit'

export default defineMeasure({
  label: 'training.measures.quiz-pass-rate',
  unit: 'percent',
  combine: 'sum',
  by: ['training.quiz-step', 'month'],
  ability: 'training.record.view',
  ratio: { of: 'training.quiz-first-passes', over: 'training.quiz-first-attempts' },
})
