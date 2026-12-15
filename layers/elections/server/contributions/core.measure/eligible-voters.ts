// Those entitled to vote in each election: now while voting is open, at close after (EL-33, R5).
import { defineMeasure } from '#kit'
import { eligibleVoters } from '../../measures'

export default defineMeasure({
  label: 'elections.measures.eligible-voters',
  unit: 'count',
  combine: 'sum',
  by: ['elections.election', 'month', 'committee-year'],
  ability: 'elections.election.view',
  read: eligibleVoters,
})
