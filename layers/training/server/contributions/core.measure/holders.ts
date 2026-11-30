// People holding a competency now (level), by competency.
import { defineMeasure } from '#kit'
import { holders } from '../../measures'

export default defineMeasure({
  label: 'training.measures.holders',
  unit: 'count',
  combine: 'level',
  by: ['training.competency'],
  ability: 'training.record.view',
  read: holders,
})
