// What income accounts were credited in the period, from sealed postings (REP-20).
import { defineMeasure } from '#kit'
import { ACCOUNT_KEY, INCOME_KEYS, income } from '../../measures'

export default defineMeasure({
  label: 'finance.measures.income',
  unit: 'money',
  combine: 'sum',
  by: INCOME_KEYS,
  filters: [ACCOUNT_KEY],
  ability: 'finance.ledger.view',
  read: income,
})
