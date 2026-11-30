// Turnout: papers cast over those entitled, worked out by core group by group (EL-33).
import { defineMeasure } from '#kit'

export default defineMeasure({
  label: 'elections.measures.turnout',
  unit: 'percent',
  combine: 'sum',
  by: ['elections.election', 'month', 'committee-year'],
  ability: 'elections.election.view',
  ratio: { of: 'elections.ballots-cast', over: 'elections.eligible-voters' },
})
