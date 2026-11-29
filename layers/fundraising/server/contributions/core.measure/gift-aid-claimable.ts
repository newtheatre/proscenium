// Gift Aid still to claim on eligible gifts received in the period, at the current rate.
import { defineMeasure } from '#kit'
import { giftAidClaimable } from '../../donation-measures'

export default defineMeasure({
  label: 'fundraising.measures.gift-aid-claimable',
  unit: 'money',
  combine: 'sum',
  by: ['fundraising.fund', 'month'],
  ability: 'fundraising.claim.prepare',
  read: giftAidClaimable,
})
