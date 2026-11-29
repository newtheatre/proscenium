// People who gave in the period, each counted once.
import { defineMeasure } from '#kit'
import { donors } from '../../donation-measures'

export default defineMeasure({
  label: 'fundraising.measures.donors',
  unit: 'count',
  combine: 'distinct',
  by: ['fundraising.channel', 'month'],
  ability: 'fundraising.donation.view',
  read: donors,
})
