// Refunds that went back to the payer, by the way the money came and the till (REP-20).
import { defineMeasure } from '#kit'
import { MONEY_FILTERS, MONEY_KEYS, refundsPaid } from '../../measures'

export default defineMeasure({
  label: 'payments.measures.refunds-paid',
  unit: 'money',
  combine: 'sum',
  by: MONEY_KEYS,
  filters: MONEY_FILTERS,
  ability: 'finance.ledger.view',
  read: refundsPaid,
})
