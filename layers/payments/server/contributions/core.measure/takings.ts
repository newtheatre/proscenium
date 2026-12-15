// Money taken: payments that succeeded, by the way it was paid and the till (REP-20).
import { defineMeasure } from '#kit'
import { MONEY_FILTERS, MONEY_KEYS, takings } from '../../measures'

export default defineMeasure({
  label: 'payments.measures.takings',
  unit: 'money',
  combine: 'sum',
  by: MONEY_KEYS,
  filters: MONEY_FILTERS,
  ability: 'finance.ledger.view',
  read: takings,
})
