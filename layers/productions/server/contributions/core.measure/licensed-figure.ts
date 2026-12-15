// The figure each royalty licence names (gross, net or net of VAT), by performance, as its return reads it.
import { defineMeasure } from '#kit'
import { sumReturnLines } from '../../royalty-measures'

export default defineMeasure({ label: 'productions.measures.licensed-figure', unit: 'money', combine: 'sum', by: ['performance', 'production'], ability: 'productions.licence.view', read: query => sumReturnLines(query, 'figure') })
