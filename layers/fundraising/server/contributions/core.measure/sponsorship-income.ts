// Sponsorship income credited in the period, from the ledger.
import { defineMeasure } from '#kit'
import { sponsorshipIncome } from '../../donation-measures'

export default defineMeasure({
  label: 'fundraising.measures.sponsorship-income',
  unit: 'money',
  combine: 'sum',
  by: [],
  ability: 'fundraising.sponsorship.view',
  read: sponsorshipIncome,
})
