// Performances that go ahead: scheduled or done, never a draft or a cancelled one.
import { defineMeasure } from '#kit'
import { programmeFigure, PROGRAMME_KEYS } from '../../measures/programme'

export default defineMeasure({ label: 'core.measures.performances-count', unit: 'count', combine: 'sum', by: PROGRAMME_KEYS, filters: ['venue', 'space', 'season'], ability: 'core.production.view', read: query => programmeFigure(query, 'count') })
