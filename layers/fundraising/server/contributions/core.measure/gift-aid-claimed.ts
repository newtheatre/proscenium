// Gift Aid in claims recorded as submitted to HMRC in the period, on the day submitted.
import { defineMeasure } from '#kit'
import { giftAidClaimed } from '../../donation-measures'

export default defineMeasure({
  label: 'fundraising.measures.gift-aid-claimed',
  unit: 'money',
  combine: 'sum',
  by: ['fundraising.fund', 'month'],
  ability: 'fundraising.claim.prepare',
  read: giftAidClaimed,
})
