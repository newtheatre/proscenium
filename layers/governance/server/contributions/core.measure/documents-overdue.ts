// Documents due for review: inside the review warning, not yet lapsed (level, today only).
import { defineMeasure } from '#kit'
import { documentRows, KIND } from '../../measures'

export default defineMeasure({
  label: 'governance.measures.documents-overdue',
  unit: 'count',
  combine: 'level',
  by: [KIND],
  ability: 'governance.document.manage',
  read: query => documentRows('due', query),
})
