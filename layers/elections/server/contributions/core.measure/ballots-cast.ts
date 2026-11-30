// Papers cast in each election, in person and online (EL-33).
import { defineMeasure } from '#kit'
import { ballotsCast } from '../../measures'

export default defineMeasure({
  label: 'elections.measures.ballots-cast',
  unit: 'count',
  combine: 'sum',
  by: ['elections.election', 'month', 'committee-year'],
  ability: 'elections.election.view',
  read: ballotsCast,
})
