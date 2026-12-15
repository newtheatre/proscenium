// What funders paid against awards, from the grant income accounts in the ledger (M7).
import { defineMeasure } from '#kit'
import { GRANT_ABILITY, grantsReceived } from '../../grant-measures'

export default defineMeasure({
  label: 'fundraising.measures.grants-received',
  unit: 'money',
  combine: 'sum',
  by: [],
  ability: GRANT_ABILITY,
  read: grantsReceived,
})
