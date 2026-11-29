// Licences: those on productions playing in the period, by state.
import { defineMeasure } from '#kit'
import { countLicences } from '../../measures'

export default defineMeasure({ label: 'productions.measures.licences', unit: 'count', combine: 'level', by: ['production', 'productions.licence-state'], filters: ['productions.licence-state'], ability: 'productions.licence.view', read: countLicences })
