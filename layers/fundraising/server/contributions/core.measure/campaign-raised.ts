// What campaigns raised in the period (K1), money raised elsewhere counted on the day each opened.
import { defineMeasure } from '#kit'
import { campaignRaised } from '../../donation-measures'

export default defineMeasure({
  label: 'fundraising.measures.campaign-raised',
  unit: 'money',
  combine: 'sum',
  by: ['fundraising.campaign'],
  ability: 'fundraising.donation.view',
  read: campaignRaised,
})
