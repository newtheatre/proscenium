// Planners: the distinct people with at least one starred performance in the period (AT-2).
import { defineMeasure } from '#kit'
import { ABILITY, countPlanners, PLANNER_KEYS } from '../../measures'

export default defineMeasure({
  label: 'festival.measures.planners',
  unit: 'count',
  combine: 'distinct',
  by: PLANNER_KEYS,
  ability: ABILITY,
  read: query => countPlanners(query),
})
