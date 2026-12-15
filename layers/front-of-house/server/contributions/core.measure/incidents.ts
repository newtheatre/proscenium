// REP-19: Incidents and near misses that happened, never what happened or who.
import { defineMeasure } from '#kit'
import { readIncidents, INCIDENT_KEYS } from '../../measures'

export default defineMeasure({
  label: 'front-of-house.measures.incidents',
  unit: 'count',
  combine: 'sum',
  by: INCIDENT_KEYS,
  filters: ['front-of-house.incident-kind', 'front-of-house.severity', 'front-of-house.incident-category'],
  ability: 'front-of-house.night-report.view',
  read: readIncidents,
})
