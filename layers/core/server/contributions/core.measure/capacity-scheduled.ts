// Seats scheduled: each performance's capacity, from the performance, its production or its space.
import { defineMeasure } from '#kit'
import { programmeFigure, PROGRAMME_KEYS } from '../../measures/programme'

export default defineMeasure({ label: 'core.measures.capacity-scheduled', unit: 'count', combine: 'sum', by: PROGRAMME_KEYS, filters: ['venue', 'space', 'season'], ability: 'core.production.view', read: query => programmeFigure(query, 'seats') })
