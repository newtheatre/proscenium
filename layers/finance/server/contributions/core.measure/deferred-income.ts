// Money held against performances at the period's end, such as tickets sold for a night to come (REP-20).
import { defineMeasure } from '#kit'
import { ACCOUNT_KEY, DEFERRED_KEYS, deferredIncome } from '../../measures'

export default defineMeasure({
  label: 'finance.measures.deferred-income',
  unit: 'money',
  combine: 'level',
  by: DEFERRED_KEYS,
  filters: [ACCOUNT_KEY],
  ability: 'finance.ledger.view',
  read: deferredIncome,
})
