// Royalty due: royalty fees not withdrawn on productions playing in the period, estimated or returned.
import { defineMeasure } from '#kit'
import { sumRoyalties } from '../../measures'

export default defineMeasure({ label: 'productions.measures.royalty-due', unit: 'money', combine: 'sum', by: ['production'], ability: 'productions.licence.view', read: sumRoyalties })
