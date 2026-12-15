// Gifts received in the period, not counting one refunded in full.
import { defineMeasure } from '#kit'
import { donationsCount, GIFT_KEYS } from '../../donation-measures'

export default defineMeasure({
  label: 'fundraising.measures.donations-count',
  unit: 'count',
  combine: 'sum',
  by: GIFT_KEYS,
  ability: 'fundraising.donation.view',
  read: donationsCount,
})
