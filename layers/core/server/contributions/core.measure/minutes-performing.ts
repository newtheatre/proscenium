// Time on stage: from each performance's start to its end, or a drop-in's opening hours.
import { defineMeasure } from '#kit'
import { programmeFigure, PROGRAMME_KEYS } from '../../measures/programme'

export default defineMeasure({ label: 'core.measures.minutes-performing', unit: 'minutes', combine: 'sum', by: PROGRAMME_KEYS, filters: ['venue', 'space', 'season'], ability: 'core.production.view', read: query => programmeFigure(query, 'minutes') })
