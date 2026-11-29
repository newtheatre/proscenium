// Loans out now, by production or department.
import { defineMeasure } from '#kit'
import { countLoansOut } from '../../measures'

export default defineMeasure({
  label: 'inventory.measures.loans-out',
  unit: 'count',
  combine: 'level',
  by: ['production', 'inventory.department'],
  ability: 'inventory.loan.view',
  read: countLoansOut,
})
