// Documents lapsed: in force, past their review date without a sign-off (level, today only).
import { defineMeasure } from '#kit'
import { documentRows, KIND } from '../../measures'

export default defineMeasure({
  label: 'governance.measures.documents-lapsed',
  unit: 'count',
  combine: 'level',
  by: [KIND],
  ability: 'governance.document.manage',
  read: query => documentRows('lapsed', query),
})
