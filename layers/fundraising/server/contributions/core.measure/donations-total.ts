// What gifts received in the period came to, less refunds (K1).
import { defineMeasure } from '#kit'
import { donationsTotal, GIFT_KEYS } from '../../donation-measures'

export default defineMeasure({
  label: 'fundraising.measures.donations-total',
  unit: 'money',
  combine: 'sum',
  by: GIFT_KEYS,
  ability: 'fundraising.donation.view',
  read: donationsTotal,
})
