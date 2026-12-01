// Pass income: what was paid for passes, and credit moved to them from tickets they cover, from the ledger.
import { defineMeasure } from '#kit'
import { ABILITY } from '../../measures'
import { sumPassIncome } from '../../pass-measures'

export default defineMeasure({ label: 'box-office.measures.pass-income', unit: 'money', combine: 'sum', by: ['day', 'month'], ability: ABILITY, read: sumPassIncome })
