// Royalty due: by production, the royalty fees not withdrawn, estimated or returned; by performance,
// each performance's royalty on the return (PD-26).
import { defineMeasure } from '#kit'
import { sumRoyalties } from '../../measures'
import { sumReturnLines } from '../../royalty-measures'

export default defineMeasure({
  label: 'productions.measures.royalty-due',
  unit: 'money',
  combine: 'sum',
  by: ['performance', 'production'],
  ability: 'productions.licence.view',
  read: query => query.by.includes('performance') ? sumReturnLines(query, 'royalty') : sumRoyalties(query),
})
